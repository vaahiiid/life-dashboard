import Link from "next/link";
import { Scale } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { addDays, gbp, londonToday } from "@/lib/dates";
import { shortDay, tripTotal, weekStart } from "@/lib/shopping";
import { Progress } from "@/components/ui/progress";
import { addTrip } from "./actions";
import { ReceiptUpload } from "./receipt-upload";
import { Nav } from "../nav";

type Trip = { id: string; shop: string; day: string; receipt_total: number | null; shopping_items: { price: number; category: string }[] };

export default async function ShoppingPage() {
  const today = londonToday();
  const thisWeek = weekStart(today);
  const from = addDays(thisWeek, -7 * 7);
  const supabase = await createClient();
  const [{ data }, { data: shopRows }] = await Promise.all([
    supabase.from("shopping_trips").select("id,shop,day,receipt_total,shopping_items(price,category)").gte("day", from).order("day", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("shopping_trips").select("shop").order("day", { ascending: false }).limit(200),
  ]);
  const trips = (data ?? []) as Trip[];
  const shops = [...new Set((shopRows ?? []).map((s) => s.shop))];

  const weeks = Array.from({ length: 8 }, (_, k) => addDays(thisWeek, -7 * (7 - k)));
  const weekly = weeks.map((w) => trips.filter((t) => weekStart(t.day) === w).reduce((a, t) => a + tripTotal(t), 0));
  const max = Math.max(1, ...weekly);
  const now = weekly[7];
  const last = weekly[6];
  const used = weekly.slice(0, 7).filter((v) => v > 0);
  const avg = used.length ? used.reduce((a, b) => a + b, 0) / used.length : 0;

  const month = today.slice(0, 7);
  const byCat = new Map<string, number>();
  for (const t of trips.filter((t) => t.day.startsWith(month))) {
    if (!t.shopping_items.length && t.receipt_total) byCat.set("Not itemised", (byCat.get("Not itemised") ?? 0) + Number(t.receipt_total));
    for (const i of t.shopping_items) byCat.set(i.category, (byCat.get(i.category) ?? 0) + Number(i.price));
  }
  const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
  const monthTotal = cats.reduce((a, [, v]) => a + v, 0);

  return (
    <>
      <Nav current="shopping" />
      <div className="row-between" style={{ alignItems: "baseline" }}>
        <h1>Shopping</h1>
        <Link href="/shopping/compare" className="inline-flex items-center gap-1 font-medium"><Scale className="size-4" /> Compare prices</Link>
      </div>

      <section className="card">
        <h2>Add a shop</h2>
        <ReceiptUpload />
        <p className="meta" style={{ margin: "10px 0 6px" }}>Or type it in:</p>
        <form action={addTrip} className="row" style={{ flexWrap: "wrap", gap: 8 }}>
          <input name="shop" placeholder="Shop, e.g. Tesco" list="shops" required style={{ flex: "2 1 160px" }} />
          <datalist id="shops">{shops.map((s) => <option key={s} value={s} />)}</datalist>
          <input type="date" name="day" defaultValue={today} style={{ flex: "1 1 140px" }} />
          <input name="receipt_total" inputMode="decimal" placeholder="Total £ (optional)" style={{ flex: "1 1 120px" }} />
          <button>Add and list items</button>
        </form>
      </section>

      <section className="card">
        <h2>This week</h2>
        <div className="row-between"><span>Spent so far</span><strong style={{ fontSize: "1.4rem" }}>{gbp(now)}</strong></div>
        <div className="row-between"><span>Last week</span><span>{gbp(last)}</span></div>
        <div className="row-between"><span>Your usual week</span><span>{avg ? gbp(avg) : "–"}</span></div>
        {avg > 0 && (
          <p className="meta" style={{ marginTop: 6, whiteSpace: "normal" }}>
            {now <= avg ? `${gbp(avg - now)} under your usual week so far.` : `${gbp(now - avg)} over your usual week.`}
          </p>
        )}
      </section>

      <section className="card">
        <h2>Last 8 weeks</h2>
        <div className="grid gap-2">
          {weeks.map((w, k) => (
            <div key={w} className="grid items-center gap-3" style={{ gridTemplateColumns: "5.5rem 1fr 5rem" }}>
              <span className="meta">{k === 7 ? "This week" : shortDay(w)}</span>
              <Progress value={(weekly[k] / max) * 100} color="var(--area)" />
              <span style={{ textAlign: "right", fontWeight: k === 7 ? 700 : 400 }}>{weekly[k] ? gbp(weekly[k]) : "–"}</span>
            </div>
          ))}
        </div>
      </section>

      {cats.length > 0 && (
        <section className="card">
          <h2>This month by type · {gbp(monthTotal)}</h2>
          <div className="grid gap-2">
            {cats.map(([c, v]) => (
              <div key={c} className="grid items-center gap-3" style={{ gridTemplateColumns: "7.5rem 1fr 5rem" }}>
                <span>{c}</span>
                <Progress value={(v / monthTotal) * 100} color="var(--area)" />
                <span style={{ textAlign: "right" }}>{gbp(v)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card">
        <h2>Recent shops</h2>
        {trips.length === 0 ? (
          <p className="meta" style={{ whiteSpace: "normal" }}>Nothing yet. Add a receipt photo or type in your last shop.</p>
        ) : (
          <ul className="items">
            {trips.slice(0, 30).map((t) => (
              <li key={t.id}>
                <Link href={`/shopping/${t.id}`} className="title grow">
                  {t.shop}
                  <br />
                  <span className="meta">{shortDay(t.day)} · {t.shopping_items.length ? `${t.shopping_items.length} item${t.shopping_items.length > 1 ? "s" : ""}` : "no items listed"}</span>
                </Link>
                <strong>{gbp(tripTotal(t))}</strong>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
