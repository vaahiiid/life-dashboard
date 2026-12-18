import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { getVercelOidcToken } from "@vercel/oidc";
import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { londonToday } from "@/lib/dates";
import { CATEGORIES, itemKey } from "@/lib/shopping";

export const maxDuration = 60;

const Receipt = z.object({
  shop: z.string(),
  date: z.string().describe("YYYY-MM-DD, or empty if not printed"),
  total: z.number().describe("Total paid in pounds, or 0 if not printed"),
  items: z.array(
    z.object({
      name: z.string().describe("Short plain name, e.g. 'Semi skimmed milk 2L'"),
      category: z.enum(CATEGORIES as [string, ...string[]]),
      qty: z.number(),
      price: z.number().describe("Line total paid in pounds, after any discount on that line"),
    }),
  ),
});

const PROMPT = `Read this UK shop receipt. Return the shop name, the date, the total paid, and every item line.
- If there are several photos, they are parts of ONE long receipt in order: lines that appear in two photos (overlap) are counted once.
- Write item names in plain words without codes, keeping size or weight (e.g. "Bananas loose", "Heinz baked beans 415g").
- price is what was paid for that line; if a discount, Clubcard/Nectar price or multi-buy saving is printed under an item, subtract it from that item.
- If a line says e.g. "2 x £1.25", qty is 2 and price is 2.50.
- Include carrier bag charges as Household.
- Skip payment, change, VAT, points and coupon summary lines.
- If something is unreadable, make your best guess rather than leaving it out.`;

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
type ImageType = (typeof IMAGE_TYPES)[number];

/**
 * Which AI reads the receipt:
 * 1. ANTHROPIC_API_KEY set in Vercel -> Anthropic directly.
 * 2. Otherwise Vercel AI Gateway, with AI_GATEWAY_API_KEY or the project's own sign-in (OIDC) on Vercel.
 */
async function reader(): Promise<{ client: Anthropic; model: string } | null> {
  if (process.env.ANTHROPIC_API_KEY) {
    return { client: new Anthropic(), model: process.env.RECEIPT_MODEL || "claude-opus-5-5" };
  }
  let token = process.env.AI_GATEWAY_API_KEY;
  if (!token && process.env.VERCEL) token = await getVercelOidcToken().catch(() => undefined);
  if (!token) return null;
  return {
    client: new Anthropic({ apiKey: token, baseURL: "https://ai-gateway.vercel.sh" }),
    model: process.env.RECEIPT_GATEWAY_MODEL || "anthropic/claude-opus-5.5",
  };
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });

  const ai = await reader();
  if (!ai) return NextResponse.json({ error: "Receipt reading isn't switched on yet. Type it in for now.", code: "no_key" }, { status: 501 });

  const files = (await request.formData()).getAll("photo").filter((f): f is File => f instanceof Blob && f.size > 0);
  if (!files.length) return NextResponse.json({ error: "No photo received." }, { status: 400 });
  if (files.length > 4) return NextResponse.json({ error: "Up to 4 photos per receipt." }, { status: 400 });
  if (files.reduce((a, f) => a + f.size, 0) > 4_000_000) return NextResponse.json({ error: "Those photos are too large. Try fewer photos." }, { status: 413 });

  const content: Anthropic.ContentBlockParam[] = [];
  for (const f of files) {
    const data = Buffer.from(await f.arrayBuffer()).toString("base64");
    if (f.type === "application/pdf") content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data } });
    else if ((IMAGE_TYPES as readonly string[]).includes(f.type)) content.push({ type: "image", source: { type: "base64", media_type: f.type as ImageType, data } });
    else return NextResponse.json({ error: "That file type can't be read. Use a photo (JPG or PNG) or a PDF receipt." }, { status: 415 });
  }
  content.push({ type: "text", text: PROMPT });

  let parsed: z.infer<typeof Receipt> | null = null;
  try {
    const response = await ai.client.messages.parse({
      model: ai.model,
      max_tokens: 16000,
      output_config: { effort: "low", format: zodOutputFormat(Receipt) },
      messages: [{ role: "user", content }],
    });
    if (response.stop_reason !== "refusal") parsed = response.parsed_output;
  } catch (err) {
    const status = err instanceof Anthropic.APIError ? err.status : undefined;
    console.error("receipt read failed", err instanceof Anthropic.APIError ? `${err.status} ${err.message}` : err);
    if (status === 401 || status === 403) return NextResponse.json({ error: "The AI key was refused. Check the key in Vercel settings.", code: "bad_key" }, { status: 502 });
    if (status === 402 || (status === 400 && /credit|balance|billing/i.test(String((err as Error).message)))) {
      return NextResponse.json({ error: "The AI account has run out of credit. Top it up, then try again.", code: "no_credit" }, { status: 502 });
    }
    if (status === 429) return NextResponse.json({ error: "Too many scans just now. Wait a minute and try again." }, { status: 429 });
    return NextResponse.json({ error: "Could not read that receipt right now. Try again, or type it in." }, { status: 502 });
  }
  if (!parsed || !parsed.items.length) {
    return NextResponse.json({ error: "Couldn't find any items. Try a clearer, flatter photo in good light, or type it in." }, { status: 422 });
  }

  const day = /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) && parsed.date <= londonToday() ? parsed.date : londonToday();
  const { data: trip, error } = await supabase
    .from("shopping_trips")
    .insert({ shop: parsed.shop.trim().slice(0, 80) || "Shop", day, receipt_total: parsed.total > 0 ? Math.round(parsed.total * 100) / 100 : null, notes: "Read from a receipt photo" })
    .select("id")
    .single();
  if (error || !trip) return NextResponse.json({ error: "Could not save. Please try again." }, { status: 500 });

  const items = parsed.items.map((i) => ({
    trip_id: trip.id,
    name: i.name.trim().slice(0, 120) || "Item",
    category: i.category,
    qty: i.qty > 0 ? i.qty : 1,
    price: Math.round(Math.max(0, i.price) * 100) / 100,
  }));
  await supabase.from("shopping_items").insert(items);

  // Tick off anything on the shopping list that this receipt shows was bought (ticked, never deleted).
  let ticked = 0;
  const { data: open } = await supabase.from("shopping_list").select("id,name").eq("done", false).is("cleared_at", null);
  if (open?.length) {
    const bought = items.map((i) => itemKey(i.name));
    const ids = open
      .filter((l) => {
        const words = itemKey(l.name).replace(/^\d+\s*x?\s*/, "").split(" ").filter((w) => w.length > 2);
        return words.length > 0 && bought.some((b) => words.every((w) => b.includes(w.replace(/(es|s)$/, ""))));
      })
      .map((l) => l.id);
    if (ids.length) {
      await supabase.from("shopping_list").update({ done: true, done_at: new Date().toISOString() }).in("id", ids);
      ticked = ids.length;
    }
  }
  return NextResponse.json({ id: trip.id, items: items.length, ticked });
}
