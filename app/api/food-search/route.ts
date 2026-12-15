import { NextResponse, type NextRequest } from "next/server";

// Free food database (Open Food Facts). Values come per 100 g (or 100 ml), plus the pack's serving when known.
const FIELDS = [
  "code", "product_name", "product_name_en", "brands", "quantity", "nutriments", "serving_size", "serving_quantity",
  "image_front_small_url", "image_front_url", "nutriscore_grade", "nova_group", "ingredients_text_en", "ingredients_text",
  "allergens_tags", "traces_tags", "categories_tags", "nutrition_data_per",
].join(",");
const UA = "LifeDashboard/1.0 (personal dashboard)";

type P = Record<string, unknown> & { nutriments?: Record<string, number | string> };

const n1 = (v: unknown, dp = 1) => {
  const x = Number(v);
  if (!Number.isFinite(x) || x < 0) return null;
  const f = 10 ** dp;
  return Math.round(x * f) / f;
};
const tags = (v: unknown) => (Array.isArray(v) ? (v as string[]).map((t) => t.replace(/^[a-z]{2}:/, "").replace(/-/g, " ")) : []);

function shape(p: P) {
  const n = p.nutriments ?? {};
  const kcal = n["energy-kcal_100g"] ?? (n["energy_100g"] ? Number(n["energy_100g"]) / 4.184 : undefined);
  const salt = n["salt_100g"] ?? (n["sodium_100g"] != null ? Number(n["sodium_100g"]) * 2.5 : undefined);
  const serving = Number(p.serving_quantity);
  const brand = typeof p.brands === "string" ? p.brands.split(",")[0].trim() : "";
  const cats = Array.isArray(p.categories_tags) ? (p.categories_tags as string[]) : [];
  const code = String(p.code ?? "");
  const servingOk = Number.isFinite(serving) && serving > 0;
  return {
    source: "off" as const,
    ref: code ? `off:${code}` : null,
    portions: servingOk ? [{ label: typeof p.serving_size === "string" && p.serving_size.length < 40 ? `1 serving (${p.serving_size})` : "1 serving", g: Math.round(serving * 10) / 10 }] : [],
    code,
    name: String(p.product_name_en || p.product_name || "").trim() || "Unnamed product",
    brand: brand || null,
    quantity: typeof p.quantity === "string" ? p.quantity : null,
    image: (p.image_front_small_url || p.image_front_url || null) as string | null,
    drink: cats.includes("en:beverages") && !cats.includes("en:plant-based-foods"),
    per100: {
      kcal: n1(kcal, 0),
      protein_g: n1(n["proteins_100g"]),
      carbs_g: n1(n["carbohydrates_100g"]),
      sugar_g: n1(n["sugars_100g"]),
      fat_g: n1(n["fat_100g"]),
      sat_fat_g: n1(n["saturated-fat_100g"]),
      fibre_g: n1(n["fiber_100g"]),
      salt_g: n1(salt, 2),
    },
    servingG: Number.isFinite(serving) && serving > 0 ? Math.round(serving * 10) / 10 : null,
    servingLabel: typeof p.serving_size === "string" ? p.serving_size : null,
    nutriscore: typeof p.nutriscore_grade === "string" && /^[a-e]$/.test(p.nutriscore_grade) ? p.nutriscore_grade : null,
    nova: [1, 2, 3, 4].includes(Number(p.nova_group)) ? Number(p.nova_group) : null,
    ingredients: String(p.ingredients_text_en || p.ingredients_text || "").slice(0, 1500) || null,
    allergens: tags(p.allergens_tags),
    traces: tags(p.traces_tags),
  };
}

/** A QR code on a pack is often a GS1 Digital Link (…/01/<barcode>/…). Pull the barcode out of it. */
function toBarcode(raw: string) {
  const link = raw.match(/\/01\/(\d{8,14})/);
  if (link) return link[1].replace(/^0+(?=\d{13})/, "");
  return raw.replace(/\D/g, "").slice(0, 20);
}

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim().slice(0, 80) ?? "";
  const rawCode = request.nextUrl.searchParams.get("barcode")?.slice(0, 300) ?? "";
  try {
    if (rawCode) {
      const code = toBarcode(rawCode);
      if (code.length < 6) return NextResponse.json({ results: [], code, error: "That code isn't a product barcode." });
      const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${FIELDS}`, { headers: { "User-Agent": UA }, next: { revalidate: 86400 } });
      const j = r.ok || r.status === 404 ? await r.json() : null;
      if (!j) throw new Error("busy");
      return NextResponse.json({ code, results: j?.product ? [shape(j.product)] : [] });
    }
    if (q.length < 2) return NextResponse.json({ results: [] });
    const url = `https://uk.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=15&fields=${FIELDS}`;
    const r = await fetch(url, { headers: { "User-Agent": UA }, next: { revalidate: 3600 } });
    const j = await r.json();
    const results = ((j?.products ?? []) as P[]).map(shape).filter((x) => Object.values(x.per100).some((v) => v != null));
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ results: [], error: "The food database is busy. Try again in a minute, or add it yourself." }, { status: 502 });
  }
}
