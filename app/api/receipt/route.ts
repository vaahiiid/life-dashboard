import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { getVercelOidcToken } from "@vercel/oidc";
import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { londonToday } from "@/lib/dates";
import { CATEGORIES, itemKey } from "@/lib/shopping";

export const maxDuration = 120;

const Receipt = z.object({
  shop: z.string(),
  date: z.string().describe("YYYY-MM-DD, or empty if not printed"),
  items: z.array(
    z.object({
      name: z.string().describe("Short plain name, e.g. 'Semi skimmed milk 2L'"),
      category: z.enum(CATEGORIES as [string, ...string[]]),
      qty: z.number(),
      price: z.number().describe("Line price in pounds as printed for the item, BEFORE any discount or saving"),
      discount: z.number().describe("Total saved on this item in pounds as a positive number (loyalty price, multibuy share, reduced), or 0"),
      discount_label: z.string().describe("What the saving was, e.g. 'More Card price', 'Clubcard price', '3 for £2', 'Reduced'; empty if none"),
    }),
  ),
  other_discounts: z
    .array(z.object({ label: z.string(), amount: z.number().describe("Positive amount saved in pounds") }))
    .describe("Savings that are not tied to one item: coupons, money-off vouchers, staff discount, multibuy deals across different items you could not split"),
  subtotal: z.number().describe("Subtotal / balance before savings if printed, else 0"),
  total_savings_printed: z.number().describe("The receipt's own 'total savings' / 'you saved' figure if printed, else 0"),
  total: z.number().describe("Final amount paid (TOTAL / BALANCE DUE / amount charged to card) in pounds, or 0 if not printed"),
});
type Reading = z.infer<typeof Receipt>;

const PROMPT = `Read this UK shop receipt completely and exactly. Return the shop, the date, every item line, every discount, and the final total paid.
- If there are several photos, they are parts of ONE long receipt in order: lines that appear in two photos (overlap) are counted once.
- Item names in plain words without codes, keeping size or weight (e.g. "Bananas loose", "Heinz baked beans 415g").
- price = the price printed for the line before any saving. If a line says "2 x £1.25", qty is 2 and price is 2.50.
- DISCOUNTS ARE IMPORTANT. Find every saving anywhere on the receipt and put it on the item it belongs to (discount + discount_label):
  * Tesco "Clubcard Price"/"Cc" lines, Sainsbury's "Nectar Price", Lidl Plus, Co-op member price, printed under an item with a minus sign.
  * Morrisons "More Card" / "Multisave" / "Price cuts": often listed together in a SAVINGS section near the bottom, each naming the item. Match each one to its item by name.
  * Multibuys ("3 for £5", "Any 2 for £3"): split the saving across the items in the deal if they are clear; otherwise put it in other_discounts.
  * "Reduced"/yellow sticker prices: discount = normal price - reduced price if both are printed; otherwise price is the reduced price and discount 0.
  * Coupons, vouchers, "£x off when you spend £y", staff discount: other_discounts.
- A "Total savings"/"You saved" summary line is only a summary: copy it into total_savings_printed, never add it again as a discount.
- Carrier bag charges are items in Household.
- Skip payment, change, VAT, points balance and card lines.
- CHECK: sum(price) - sum(discount) - sum(other_discounts) must equal total. If it doesn't, look again for a missed saving, a missed item, or a misread digit before answering.
- If something is unreadable, make your best guess rather than leaving it out.`;

const round = (n: number) => Math.round(n * 100) / 100;
/** How far the reading is from the printed total (0 = it adds up). */
function gap(r: Reading) {
  if (!(r.total > 0)) return 0;
  const net = r.items.reduce((a, i) => a + i.price - Math.max(0, i.discount), 0) - r.other_discounts.reduce((a, d) => a + Math.abs(d.amount), 0);
  return round(net - r.total);
}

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

  let parsed: Reading | null = null;
  const ask = async (extra: Anthropic.MessageParam[] = []) => {
    const response = await ai.client.messages.parse({
      model: ai.model,
      max_tokens: 16000,
      output_config: { effort: "medium", format: zodOutputFormat(Receipt) },
      messages: [{ role: "user", content }, ...extra],
    });
    return response.stop_reason === "refusal" ? null : response.parsed_output;
  };
  try {
    parsed = await ask();
    // Self-check: if the lines don't add up to the total, ask once more with the difference.
    const off = parsed ? gap(parsed) : 0;
    if (parsed && Math.abs(off) >= 0.02) {
      const second = await ask([
        { role: "assistant", content: JSON.stringify(parsed) },
        {
          role: "user",
          content: `Check failed: items minus discounts come to £${(parsed.total + off).toFixed(2)} but the total paid is £${parsed.total.toFixed(2)} (${off > 0 ? `£${off.toFixed(2)} of savings or corrections missing` : `£${(-off).toFixed(2)} too little`}). Look at the receipt again line by line, especially the savings section and any minus amounts, and return the full corrected reading.`,
        },
      ]).catch(() => null);
      if (second && second.items.length && Math.abs(gap(second)) < Math.abs(off)) parsed = second;
    }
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
    .insert({ shop: parsed.shop.trim().slice(0, 80) || "Shop", day, receipt_total: parsed.total > 0 ? round(parsed.total) : null, notes: "Read from a receipt photo" })
    .select("id")
    .single();
  if (error || !trip) return NextResponse.json({ error: "Could not save. Please try again." }, { status: 500 });

  const items = parsed.items.map((i) => {
    const discount = round(Math.max(0, Math.min(i.discount, i.price)));
    return {
      trip_id: trip.id,
      name: i.name.trim().slice(0, 120) || "Item",
      category: i.category,
      qty: i.qty > 0 ? i.qty : 1,
      price: round(Math.max(0, i.price) - discount), // what was paid for the line
      discount,
      discount_label: discount > 0 ? i.discount_label.trim().slice(0, 60) || "Saving" : null,
      kind: "item",
    };
  });
  const extras = parsed.other_discounts
    .filter((d) => Math.abs(d.amount) >= 0.01)
    .map((d) => ({ trip_id: trip.id, name: d.label.trim().slice(0, 120) || "Discount", category: "Other", qty: 1, price: -round(Math.abs(d.amount)), discount: 0, discount_label: null, kind: "discount" }));
  const { error: itemsError } = await supabase.from("shopping_items").insert([...items, ...extras]);
  if (itemsError) {
    // Database without the discount columns yet: keep the net prices at least.
    await supabase.from("shopping_items").insert([...items, ...extras].map(({ discount: _d, discount_label: _l, kind: _k, ...rest }) => { void _d; void _l; void _k; return rest; }));
  }
  const saved = round(items.reduce((a, i) => a + i.discount, 0) + extras.reduce((a, d) => a - d.price, 0));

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
  return NextResponse.json({ id: trip.id, items: items.length, ticked, saved, off: gap(parsed) });
}
