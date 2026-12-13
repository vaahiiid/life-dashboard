import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays } from "@/lib/dates";

export type DrinkType = {
  id: string; name: string; emoji: string; ml: number; water_pct: number; caffeine_mg: number; kcal: number; sort: number; archived: boolean;
  caffeine_per_100ml: number; kcal_per_100ml: number; decaf_option: boolean; decaf_per_100ml: number;
};
export type DrinkSize = { id: string; name: string; emoji: string; ml: number; sort: number; archived: boolean };

const TYPE_COLS = "id,name,emoji,ml,water_pct,caffeine_mg,kcal,sort,archived,caffeine_per_100ml,kcal_per_100ml,decaf_option,decaf_per_100ml";

/**
 * Typical caffeine per 100 ml. Coffee, tea, cola and energy drink figures are the EFSA averages
 * (EFSA NDA Panel, Scientific Opinion on the safety of caffeine, 2015, Table 1, as shown by EUFIC).
 * Coffee-shop drinks depend on the number of espresso shots, so they are worked out from
 * 2 shots (EFSA espresso: 134 mg per 100 ml, about 40 mg a 30 ml shot) in a typical size.
 * Decaf: EFSA gives 2 mg per 100 ml for decaf coffee and 3 for decaf tea.
 * kcal are rough figures for plain drinks, or semi-skimmed milk for milky ones.
 */
export const DRINK_LIBRARY: { name: string; emoji: string; ml: number; water_pct: number; caffeine_per_100ml: number; kcal_per_100ml: number; decaf_option: boolean; decaf_per_100ml: number; note: string }[] = [
  { name: "Water", emoji: "💧", ml: 250, water_pct: 100, caffeine_per_100ml: 0, kcal_per_100ml: 0, decaf_option: false, decaf_per_100ml: 0, note: "" },
  { name: "Espresso", emoji: "☕", ml: 30, water_pct: 100, caffeine_per_100ml: 134, kcal_per_100ml: 2, decaf_option: true, decaf_per_100ml: 2, note: "about 40 mg a single shot" },
  { name: "Filter coffee", emoji: "☕", ml: 300, water_pct: 100, caffeine_per_100ml: 45, kcal_per_100ml: 1, decaf_option: true, decaf_per_100ml: 2, note: "about 135 mg a 300 ml mug" },
  { name: "Instant coffee", emoji: "☕", ml: 300, water_pct: 100, caffeine_per_100ml: 45, kcal_per_100ml: 1, decaf_option: true, decaf_per_100ml: 2, note: "EFSA average; many jars are lower, check yours" },
  { name: "Americano", emoji: "☕", ml: 350, water_pct: 100, caffeine_per_100ml: 23, kcal_per_100ml: 1, decaf_option: true, decaf_per_100ml: 2, note: "2 shots in 350 ml" },
  { name: "Latte", emoji: "🥛", ml: 350, water_pct: 90, caffeine_per_100ml: 23, kcal_per_100ml: 40, decaf_option: true, decaf_per_100ml: 2, note: "2 shots in 350 ml" },
  { name: "Cappuccino", emoji: "☕", ml: 300, water_pct: 90, caffeine_per_100ml: 27, kcal_per_100ml: 35, decaf_option: true, decaf_per_100ml: 2, note: "2 shots in 300 ml" },
  { name: "Flat white", emoji: "☕", ml: 220, water_pct: 90, caffeine_per_100ml: 36, kcal_per_100ml: 45, decaf_option: true, decaf_per_100ml: 2, note: "2 shots in 220 ml" },
  { name: "Black tea", emoji: "🫖", ml: 300, water_pct: 100, caffeine_per_100ml: 22, kcal_per_100ml: 1, decaf_option: true, decaf_per_100ml: 3, note: "builder's tea, English breakfast" },
  { name: "Green tea", emoji: "🍵", ml: 250, water_pct: 100, caffeine_per_100ml: 15, kcal_per_100ml: 0, decaf_option: true, decaf_per_100ml: 3, note: "" },
  { name: "Matcha latte", emoji: "🍵", ml: 350, water_pct: 90, caffeine_per_100ml: 16, kcal_per_100ml: 45, decaf_option: false, decaf_per_100ml: 0, note: "shops vary from about 28 to 99 mg a medium (Which?, 2026)" },
  { name: "Herbal tea", emoji: "🌿", ml: 300, water_pct: 100, caffeine_per_100ml: 0, kcal_per_100ml: 0, decaf_option: false, decaf_per_100ml: 0, note: "peppermint, chamomile, rooibos: no caffeine" },
  { name: "Cola", emoji: "🥤", ml: 330, water_pct: 100, caffeine_per_100ml: 11, kcal_per_100ml: 42, decaf_option: false, decaf_per_100ml: 0, note: "diet and zero: same caffeine, 0 kcal" },
  { name: "Energy drink", emoji: "⚡", ml: 250, water_pct: 100, caffeine_per_100ml: 32, kcal_per_100ml: 45, decaf_option: false, decaf_per_100ml: 0, note: "80 mg a 250 ml can" },
  { name: "Juice", emoji: "🧃", ml: 200, water_pct: 100, caffeine_per_100ml: 0, kcal_per_100ml: 45, decaf_option: false, decaf_per_100ml: 0, note: "" },
  { name: "Milk", emoji: "🥛", ml: 250, water_pct: 90, caffeine_per_100ml: 0, kcal_per_100ml: 47, decaf_option: false, decaf_per_100ml: 0, note: "semi-skimmed" },
];

// Starter drinks for a new user; all editable or removable on the Drinks page.
const STARTER_NAMES = ["Water", "Black tea", "Filter coffee", "Espresso", "Juice"];

// Starter cups and bottles; all editable or removable.
export const STARTER_SIZES = [
  { name: "Espresso shot", emoji: "☕", ml: 30, sort: 0 },
  { name: "Double shot", emoji: "☕", ml: 60, sort: 1 },
  { name: "Small cup", emoji: "🍵", ml: 150, sort: 2 },
  { name: "Glass", emoji: "🥛", ml: 250, sort: 3 },
  { name: "Mug", emoji: "☕", ml: 300, sort: 4 },
  { name: "Big cup", emoji: "🥤", ml: 400, sort: 5 },
  { name: "Bottle", emoji: "🧴", ml: 500, sort: 6 },
  { name: "Bottle", emoji: "🧴", ml: 700, sort: 7 },
  { name: "Stanley", emoji: "🥤", ml: 1200, sort: 8 },
];

/** What one drink of this type and size adds. */
export function drinkAmounts(t: Pick<DrinkType, "water_pct" | "caffeine_per_100ml" | "kcal_per_100ml" | "decaf_option" | "decaf_per_100ml">, ml: number, decaf: boolean) {
  const per = decaf && t.decaf_option ? Number(t.decaf_per_100ml) : Number(t.caffeine_per_100ml);
  return {
    water_ml: Math.round((ml * t.water_pct) / 100),
    caffeine_mg: Math.round((ml * per) / 100),
    kcal: Math.round((ml * Number(t.kcal_per_100ml)) / 100),
  };
}

export async function loadDrinkTypes(supabase: SupabaseClient): Promise<DrinkType[]> {
  const { data } = await supabase.from("drink_types").select(TYPE_COLS).order("sort").order("created_at");
  if (data && data.length) return data as DrinkType[];
  const starters = STARTER_NAMES.map((n, i) => {
    const d = DRINK_LIBRARY.find((x) => x.name === n)!;
    return { name: d.name, emoji: d.emoji, ml: d.ml, water_pct: d.water_pct, caffeine_per_100ml: d.caffeine_per_100ml, kcal_per_100ml: d.kcal_per_100ml, decaf_option: d.decaf_option, decaf_per_100ml: d.decaf_per_100ml, caffeine_mg: Math.round((d.ml * d.caffeine_per_100ml) / 100), kcal: Math.round((d.ml * d.kcal_per_100ml) / 100), sort: i };
  });
  const { data: made } = await supabase.from("drink_types").insert(starters).select(TYPE_COLS);
  return ((made ?? []) as DrinkType[]).sort((a, b) => a.sort - b.sort);
}

export async function loadDrinkSizes(supabase: SupabaseClient): Promise<DrinkSize[]> {
  const { data } = await supabase.from("drink_sizes").select("id,name,emoji,ml,sort,archived").order("sort").order("ml");
  if (data && data.length) return data as DrinkSize[];
  const { data: made } = await supabase.from("drink_sizes").insert(STARTER_SIZES).select("id,name,emoji,ml,sort,archived");
  return ((made ?? []) as DrinkSize[]).sort((a, b) => a.sort - b.sort);
}

export async function loadDrinkDay(supabase: SupabaseClient, today: string) {
  const [{ data: logs }, { data: week }, { data: profile }] = await Promise.all([
    supabase.from("drink_logs").select("id,name,emoji,ml,water_ml,caffeine_mg,kcal,decaf,at").eq("day", today).order("at", { ascending: false }),
    supabase.from("drink_logs").select("day,water_ml,caffeine_mg").gte("day", addDays(today, -6)).lte("day", today),
    supabase.from("profiles").select("water_goal_ml,caffeine_limit_mg").maybeSingle(),
  ]);
  const list = (logs ?? []) as { id: string; name: string; emoji: string; ml: number; water_ml: number; caffeine_mg: number; kcal: number; decaf: boolean; at: string }[];
  return {
    logs: list,
    water: list.reduce((a, l) => a + l.water_ml, 0),
    caffeine: list.reduce((a, l) => a + l.caffeine_mg, 0),
    kcal: list.reduce((a, l) => a + l.kcal, 0),
    goal: profile?.water_goal_ml ?? 2000,
    limit: profile?.caffeine_limit_mg ?? 400,
    week: Array.from({ length: 7 }, (_, k) => {
      const d = addDays(today, k - 6);
      const rows = (week ?? []).filter((w) => w.day === d);
      return { day: d, water: rows.reduce((a, r) => a + r.water_ml, 0), caffeine: rows.reduce((a, r) => a + r.caffeine_mg, 0) };
    }),
  };
}

export type RecentDrink = { type_id: string; ml: number; decaf: boolean; count: number };

/** Your most usual drinks (type, amount, decaf) from the last 2 weeks, for one-tap "again". */
export async function loadRecentDrinks(supabase: SupabaseClient, today: string): Promise<RecentDrink[]> {
  const { data } = await supabase
    .from("drink_logs")
    .select("type_id,ml,decaf,at")
    .gte("day", addDays(today, -14))
    .not("type_id", "is", null)
    .order("at", { ascending: false })
    .limit(200);
  const by = new Map<string, RecentDrink & { last: number }>();
  (data ?? []).forEach((r, i) => {
    const key = `${r.type_id}|${r.ml}|${r.decaf}`;
    const v = by.get(key);
    if (v) v.count++;
    else by.set(key, { type_id: r.type_id as string, ml: r.ml, decaf: !!r.decaf, count: 1, last: i });
  });
  return [...by.values()]
    .sort((a, b) => b.count - a.count || a.last - b.last)
    .slice(0, 4)
    .map(({ last: _l, ...r }) => {
      void _l;
      return r;
    });
}
