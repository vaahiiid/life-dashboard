import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, TZ } from "@/lib/dates";

export type Food = { id: string; name: string; emoji: string; portion: string | null; kcal: number; protein_g: number; sort: number; archived: boolean };
export type FoodLog = { id: string; name: string; emoji: string; meal: string; kcal: number; protein_g: number; at: string };
export const MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;
export const MEAL_LABEL: Record<string, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snacks" };

/** Guess the meal from the time of day in the UK. */
export function mealNow(now = new Date()) {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: TZ }).format(now));
  if (h >= 4 && h < 11) return "breakfast";
  if (h >= 11 && h < 15) return "lunch";
  if (h >= 17 && h < 22) return "dinner";
  return "snack";
}

export async function loadFoods(supabase: SupabaseClient): Promise<Food[]> {
  const { data } = await supabase.from("foods").select("id,name,emoji,portion,kcal,protein_g,sort,archived").order("sort").order("created_at");
  return (data ?? []) as Food[];
}

export async function loadFoodDay(supabase: SupabaseClient, today: string) {
  const from = addDays(today, -6);
  const [{ data: logs }, { data: week }, { data: drinks }, { data: gym }, { data: profile }] = await Promise.all([
    supabase.from("food_logs").select("id,name,emoji,meal,kcal,protein_g,at").eq("day", today).order("at"),
    supabase.from("food_logs").select("day,kcal,protein_g").gte("day", from).lte("day", today),
    supabase.from("drink_logs").select("day,kcal").gte("day", from).lte("day", today).gt("kcal", 0),
    supabase.from("workouts").select("day").eq("done", true).gte("day", from).lte("day", today),
    supabase.from("profiles").select("calorie_goal,protein_goal_g").maybeSingle(),
  ]);
  const list = (logs ?? []) as FoodLog[];
  const drinkKcal = (d: string) => (drinks ?? []).filter((r) => r.day === d).reduce((a, r) => a + r.kcal, 0);
  const food = list.reduce((a, l) => a + l.kcal, 0);
  return {
    logs: list,
    food,
    drinks: drinkKcal(today),
    kcal: food + drinkKcal(today),
    protein: Math.round(list.reduce((a, l) => a + Number(l.protein_g), 0)),
    goal: profile?.calorie_goal ?? 2000,
    proteinGoal: profile?.protein_goal_g ?? 0,
    week: Array.from({ length: 7 }, (_, k) => {
      const d = addDays(today, k - 6);
      const kcal = (week ?? []).filter((w) => w.day === d).reduce((a, w) => a + w.kcal, 0) + drinkKcal(d);
      return { day: d, kcal, gym: (gym ?? []).some((g) => g.day === d) };
    }),
  };
}
