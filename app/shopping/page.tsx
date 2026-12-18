import { createClient } from "@/lib/supabase/server";
import { addDays, londonToday } from "@/lib/dates";
import { itemKey, tripTotal, weekStart } from "@/lib/shopping";
import { GroceryBoard, type Suggestion, type TripCard } from "@/components/shopping/board";
import type { ListItem } from "./actions";
import { Nav } from "../nav";

export const dynamic = "force-dynamic";

type Trip = { id: string; shop: string; day: string; receipt_total: number | null; shopping_items: { price: number; category: string; kind?: string }[] };
type Bought = { name: string; category: string; qty: number; price: number; created_at: string };

/** Groceries: this week's spend vs budget, the to-buy list, receipt scan, recent shops. */
export default async function ShoppingPage() {
  const today = londonToday();
  const thisWeek = weekStart(today);
  const from = addDays(thisWeek, -7 * 7);
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const uid = auth?.claims?.sub;

  const [{ data: tripRows }, { data: listRows, error: listError }, { data: boughtRows }, { data: profile }, { data: shopRows }] = await Promise.all([
    supabase.from("shopping_trips").select("id,shop,day,receipt_total,shopping_items(price,category,kind)").gte("day", from).order("day", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("shopping_list").select("id,name,category,qty,done").is("cleared_at", null).order("created_at"),
    supabase.from("shopping_items").select("name,category,qty,price,created_at").order("created_at", { ascending: false }).limit(2000),
    uid ? supabase.from("profiles").select("grocery_budget").eq("id", uid).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("shopping_trips").select("shop").order("day", { ascending: false }).limit(200),
  ]);

  const trips = (tripRows ?? []) as Trip[];
  const weeks = Array.from({ length: 8 }, (_, k) => addDays(thisWeek, -7 * (7 - k)));
  const weekly = weeks.map((w) => ({ start: w, total: trips.filter((t) => weekStart(t.day) === w).reduce((a, t) => a + tripTotal(t), 0) }));
  const used = weekly.slice(0, 7).filter((w) => w.total > 0);
  const usual = used.length ? used.reduce((a, w) => a + w.total, 0) / used.length : 0;

  const month = today.slice(0, 7);
  const byCat = new Map<string, number>();
  for (const t of trips.filter((t) => t.day.startsWith(month))) {
    if (!t.shopping_items.length && t.receipt_total) byCat.set("Not itemised", (byCat.get("Not itemised") ?? 0) + Number(t.receipt_total));
    for (const i of t.shopping_items) if (Number(i.price) > 0) byCat.set(i.category, (byCat.get(i.category) ?? 0) + Number(i.price));
  }

  // "Buy again": things bought most often, with the last price paid for one.
  const seen = new Map<string, Suggestion & { count: number }>();
  for (const b of (boughtRows ?? []) as Bought[]) {
    const key = itemKey(b.name);
    const s = seen.get(key);
    if (s) s.count++;
    else seen.set(key, { name: b.name, category: b.category, unit: Number(b.qty) > 0 ? Number(b.price) / Number(b.qty) : Number(b.price), count: 1 });
  }
  const suggestions = [...seen.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 60).map(({ count: _c, ...s }) => { void _c; return s; });

  const recent: TripCard[] = trips.slice(0, 40).map((t) => ({ id: t.id, shop: t.shop, day: t.day, items: t.shopping_items.filter((i) => i.kind !== "discount").length, total: tripTotal(t) }));

  return (
    <>
      <Nav current="shopping" />
      <h1>Groceries</h1>
      <GroceryBoard
        today={today}
        weekly={weekly}
        usual={usual}
        budget={profile && "grocery_budget" in profile && profile.grocery_budget != null ? Number(profile.grocery_budget) : null}
        list={(listRows ?? []) as ListItem[]}
        listReady={!listError}
        suggestions={suggestions}
        trips={recent}
        month={[...byCat.entries()].sort((a, b) => b[1] - a[1])}
        shops={[...new Set((shopRows ?? []).map((s) => s.shop))].slice(0, 8)}
      />
    </>
  );
}
