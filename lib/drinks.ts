import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays } from "@/lib/dates";

export type DrinkType = { id: string; name: string; emoji: string; ml: number; water_pct: number; caffeine_mg: number; kcal: number; sort: number; archived: boolean };

// Starter drinks for a new user; all editable or removable on the Drinks page.
// Caffeine figures are typical estimates per usual size.
const STARTERS = [
  { name: "Water", emoji: "💧", ml: 250, water_pct: 100, caffeine_mg: 0, sort: 0 },
  { name: "Tea", emoji: "🍵", ml: 250, water_pct: 100, caffeine_mg: 40, sort: 1 },
  { name: "Coffee", emoji: "☕", ml: 250, water_pct: 100, caffeine_mg: 95, sort: 2 },
  { name: "Juice", emoji: "🧃", ml: 200, water_pct: 100, caffeine_mg: 0, sort: 3 },
];

export async function loadDrinkTypes(supabase: SupabaseClient): Promise<DrinkType[]> {
  const { data } = await supabase.from("drink_types").select("id,name,emoji,ml,water_pct,caffeine_mg,kcal,sort,archived").order("sort").order("created_at");
  if (data && data.length) return data as DrinkType[];
  const { data: made } = await supabase.from("drink_types").insert(STARTERS).select("id,name,emoji,ml,water_pct,caffeine_mg,kcal,sort,archived");
  return ((made ?? []) as DrinkType[]).sort((a, b) => a.sort - b.sort);
}

export async function loadDrinkDay(supabase: SupabaseClient, today: string) {
  const [{ data: logs }, { data: week }, { data: profile }] = await Promise.all([
    supabase.from("drink_logs").select("id,name,emoji,ml,water_ml,caffeine_mg,kcal,at").eq("day", today).order("at", { ascending: false }),
    supabase.from("drink_logs").select("day,water_ml,caffeine_mg").gte("day", addDays(today, -6)).lte("day", today),
    supabase.from("profiles").select("water_goal_ml,caffeine_limit_mg").maybeSingle(),
  ]);
  const list = (logs ?? []) as { id: string; name: string; emoji: string; ml: number; water_ml: number; caffeine_mg: number; kcal: number; at: string }[];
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
