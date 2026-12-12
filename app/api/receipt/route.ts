import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { londonToday } from "@/lib/dates";
import { CATEGORIES } from "@/lib/shopping";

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
- Write item names in plain words without codes, keeping size or weight (e.g. "Bananas loose", "Heinz baked beans 415g").
- price is what was paid for that line; if a discount or multi-buy saving is printed under an item, subtract it from that item.
- Include carrier bag charges as Household.
- Skip payment, change, VAT and points lines.
- If something is unreadable, make your best guess rather than leaving it out.`;

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: "Receipt reading isn't switched on yet. Type it in for now." }, { status: 501 });
  }

  const photo = (await request.formData()).get("photo");
  if (!(photo instanceof Blob) || photo.size === 0) return NextResponse.json({ error: "No photo received." }, { status: 400 });
  if (photo.size > 5_000_000) return NextResponse.json({ error: "That photo is too large." }, { status: 413 });
  const data = Buffer.from(await photo.arrayBuffer()).toString("base64");

  let parsed: z.infer<typeof Receipt> | null = null;
  try {
    const client = new Anthropic();
    const response = await client.messages.parse({
      model: process.env.RECEIPT_MODEL || "claude-opus-5-5",
      max_tokens: 16000,
      output_config: { effort: "low", format: zodOutputFormat(Receipt) },
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: "image/jpeg", data } },
            { type: "text", text: PROMPT },
          ],
        },
      ],
    });
    if (response.stop_reason !== "refusal") parsed = response.parsed_output;
  } catch (err) {
    console.error("receipt read failed", err instanceof Anthropic.APIError ? `${err.status} ${err.message}` : err);
    return NextResponse.json({ error: "Could not read that receipt right now. Try again, or type it in." }, { status: 502 });
  }
  if (!parsed || !parsed.items.length) {
    return NextResponse.json({ error: "Couldn't find any items. Try a clearer, flatter photo, or type it in." }, { status: 422 });
  }

  const day = /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) && parsed.date <= londonToday() ? parsed.date : londonToday();
  const { data: trip, error } = await supabase
    .from("shopping_trips")
    .insert({ shop: parsed.shop.trim().slice(0, 80) || "Shop", day, receipt_total: parsed.total > 0 ? Math.round(parsed.total * 100) / 100 : null, notes: "Read from a receipt photo" })
    .select("id")
    .single();
  if (error || !trip) return NextResponse.json({ error: "Could not save. Please try again." }, { status: 500 });

  await supabase.from("shopping_items").insert(
    parsed.items.map((i) => ({
      trip_id: trip.id,
      name: i.name.trim().slice(0, 120) || "Item",
      category: i.category,
      qty: i.qty > 0 ? i.qty : 1,
      price: Math.round(Math.max(0, i.price) * 100) / 100,
    })),
  );
  return NextResponse.json({ id: trip.id });
}
