import { NextResponse, type NextRequest } from "next/server";

// Free food database (Open Food Facts, UK products). Values are per 100 g and per serving when known.
const FIELDS = "code,product_name,brands,nutriments,serving_size,serving_quantity";
const UA = "LifeDashboard/1.0 (personal dashboard)";

type P = { code?: string; product_name?: string; brands?: string; serving_size?: string; serving_quantity?: number | string; nutriments?: Record<string, number | string> };

function shape(p: P) {
  const n = p.nutriments ?? {};
  const kcal100 = Number(n["energy-kcal_100g"] ?? (n["energy_100g"] ? Number(n["energy_100g"]) / 4.184 : NaN));
  const serving = Number(p.serving_quantity);
  return {
    code: p.code ?? "",
    name: [p.product_name, p.brands?.split(",")[0]].filter(Boolean).join(" · ") || "Unnamed product",
    kcal100: Number.isFinite(kcal100) ? Math.round(kcal100) : null,
    protein100: Number.isFinite(Number(n["proteins_100g"])) ? Math.round(Number(n["proteins_100g"]) * 10) / 10 : null,
    servingG: Number.isFinite(serving) && serving > 0 ? Math.round(serving) : null,
    servingLabel: p.serving_size ?? null,
  };
}

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim().slice(0, 80) ?? "";
  const code = request.nextUrl.searchParams.get("barcode")?.replace(/\D/g, "").slice(0, 20) ?? "";
  try {
    if (code) {
      const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${FIELDS}`, { headers: { "User-Agent": UA }, next: { revalidate: 86400 } });
      const j = await r.json();
      return NextResponse.json({ results: j?.product ? [shape(j.product)] : [] });
    }
    if (q.length < 2) return NextResponse.json({ results: [] });
    const url = `https://uk.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=12&fields=${FIELDS}`;
    const r = await fetch(url, { headers: { "User-Agent": UA }, next: { revalidate: 3600 } });
    const j = await r.json();
    const results = ((j?.products ?? []) as P[]).map(shape).filter((x) => x.kcal100 != null);
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ results: [], error: "Food search is busy. Try again in a minute, or add it yourself." }, { status: 502 });
  }
}
