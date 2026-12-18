import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { gbp } from "@/lib/dates";
import { itemKey, shortDay } from "@/lib/shopping";
import { Nav } from "../../nav";

type Row = { name: string; qty: number; price: number; shopping_trips: { shop: string; day: string } | null };
type Buy = { shop: string; day: string; unit: number };

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const supabase = await createClient();
  let query = supabase.from("shopping_items").select("name,qty,price,shopping_trips(shop,day)").order("created_at", { ascending: false }).limit(3000);
  if (q.trim()) query = query.ilike("name", `%${q.trim().replace(/[%_]/g, "")}%`);
  const { data } = await query;

  const groups = new Map<string, { name: string; buys: Buy[] }>();
  for (const r of (data ?? []) as unknown as Row[]) {
    if (!r.shopping_trips || !(Number(r.qty) > 0) || !(Number(r.price) > 0)) continue;
    const key = itemKey(r.name);
    const g = groups.get(key) ?? { name: r.name, buys: [] };
    g.buys.push({ shop: r.shopping_trips.shop, day: r.shopping_trips.day, unit: Number(r.price) / Number(r.qty) });
    groups.set(key, g);
  }
  const items = [...groups.values()]
    .filter((g) => q.trim() || g.buys.length > 1)
    .map((g) => {
      const buys = g.buys.sort((a, b) => (a.day < b.day ? 1 : -1));
      const latest = buys[0];
      const cheapest = buys.reduce((a, b) => (b.unit < a.unit ? b : a));
      const first = buys[buys.length - 1];
      const shops = new Map<string, number[]>();
      for (const b of buys) shops.set(b.shop, [...(shops.get(b.shop) ?? []), b.unit]);
      const byShop = [...shops.entries()].map(([shop, u]) => ({ shop, avg: u.reduce((a, b) => a + b, 0) / u.length })).sort((a, b) => a.avg - b.avg);
      return { name: g.name, count: buys.length, latest, cheapest, change: latest.unit - first.unit, byShop };
    })
    .sort((a, b) => b.count - a.count);

  return (
    <>
      <Nav current="shopping" />
      <Link href="/shopping" className="inline-flex items-center gap-1 text-sm font-medium"><ArrowLeft className="size-4" /> Shopping</Link>
      <h1 style={{ marginTop: 8 }}>Compare prices</h1>
      <form className="row" style={{ gap: 8, margin: "8px 0 16px" }}>
        <input name="q" defaultValue={q} placeholder="Find an item, e.g. milk" style={{ flex: 1 }} />
        <button>Search</button>
      </form>
      {items.length === 0 ? (
        <section className="card"><p className="meta" style={{ whiteSpace: "normal" }}>{q ? "Nothing found." : "Items you buy more than once show here, with the cheapest shop and how the price has changed."}</p></section>
      ) : (
        items.slice(0, 100).map((i) => (
          <section key={i.name} className="card">
            <div className="row-between" style={{ alignItems: "baseline" }}>
              <h2 style={{ margin: 0 }}>{i.name}</h2>
              <span className="meta">bought {i.count}×</span>
            </div>
            <div className="row-between"><span>Last paid</span><span>{gbp(i.latest.unit)} at {i.latest.shop}, {shortDay(i.latest.day)}</span></div>
            <div className="row-between"><span>Cheapest</span><strong style={{ color: "#16a34a" }}>{gbp(i.cheapest.unit)} at {i.cheapest.shop}</strong></div>
            {i.count > 1 && Math.abs(i.change) >= 0.01 && (
              <div className="row-between"><span>Price change</span><span style={{ color: i.change > 0 ? "#dc2626" : "#16a34a" }}>{i.change > 0 ? "▲ up" : "▼ down"} {gbp(Math.abs(i.change))}</span></div>
            )}
            {i.byShop.length > 1 && (
              <p className="meta" style={{ marginTop: 6, whiteSpace: "normal" }}>Average by shop: {i.byShop.map((s) => `${s.shop} ${gbp(s.avg)}`).join(" · ")}</p>
            )}
          </section>
        ))
      )}
      <p className="meta" style={{ whiteSpace: "normal" }}>Prices are per one item (line price ÷ quantity).</p>
    </>
  );
}
