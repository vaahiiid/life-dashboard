import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, TZ } from "@/lib/dates";

/** The nutrients we track, in the order a UK pack label shows them. */
export const NUTRIENTS = [
  { key: "protein_g", label: "Protein", short: "Protein", unit: "g", color: "#7a5af8", ri: 50 },
  { key: "carbs_g", label: "Carbohydrate", short: "Carbs", unit: "g", color: "#f79009", ri: 260 },
  { key: "sugar_g", label: "of which sugars", short: "Sugar", unit: "g", color: "#ee46bc", ri: 90 },
  { key: "fat_g", label: "Fat", short: "Fat", unit: "g", color: "#0ba5ec", ri: 70 },
  { key: "sat_fat_g", label: "of which saturates", short: "Saturates", unit: "g", color: "#2e90fa", ri: 20 },
  { key: "fibre_g", label: "Fibre", short: "Fibre", unit: "g", color: "#12b76a", ri: 30 },
  { key: "salt_g", label: "Salt", short: "Salt", unit: "g", color: "#667085", ri: 6 },
] as const;
export type NutrientKey = (typeof NUTRIENTS)[number]["key"];
export type Macros = Record<NutrientKey, number>;
export const NO_MACROS: Macros = { protein_g: 0, carbs_g: 0, sugar_g: 0, fat_g: 0, sat_fat_g: 0, fibre_g: 0, salt_g: 0 };
const MACRO_COLS = "protein_g,carbs_g,sugar_g,fat_g,sat_fat_g,fibre_g,salt_g";

export type Food = Macros & { id: string; name: string; emoji: string; portion: string | null; kcal: number; sort: number; archived: boolean; grams: number | null; barcode: string | null; brand: string | null; image_url: string | null };
export type FoodLog = Macros & { id: string; name: string; emoji: string; meal: string; kcal: number; at: string; grams: number | null };
export type FoodGoals = { kcal: number; protein: number; carbs: number; fat: number; fibre: number; sugar: number; salt: number };

/** UK front-of-pack traffic lights (FSA/DHSC guidance), per 100 g of food or per 100 ml of drink. */
const LIGHTS = {
  food: { fat_g: [3, 17.5], sat_fat_g: [1.5, 5], sugar_g: [5, 22.5], salt_g: [0.3, 1.5] },
  drink: { fat_g: [1.5, 8.75], sat_fat_g: [0.75, 2.5], sugar_g: [2.5, 11.25], salt_g: [0.3, 0.75] },
} as const;
export type Light = "low" | "medium" | "high";
export function trafficLight(key: "fat_g" | "sat_fat_g" | "sugar_g" | "salt_g", per100: number, drink = false): Light {
  const [lo, hi] = LIGHTS[drink ? "drink" : "food"][key];
  return per100 <= lo ? "low" : per100 > hi ? "high" : "medium";
}
export const LIGHT_COLOUR: Record<Light, string> = { low: "#12b76a", medium: "#f79009", high: "#f04438" };

export function sumMacros(rows: Partial<Record<NutrientKey, number | string>>[]): Macros {
  const out = { ...NO_MACROS };
  for (const r of rows) for (const n of NUTRIENTS) out[n.key] += Number(r[n.key] ?? 0) || 0;
  for (const n of NUTRIENTS) out[n.key] = Math.round(out[n.key] * 10) / 10;
  return out;
}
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
  const { data } = await supabase.from("foods").select(`id,name,emoji,portion,kcal,sort,archived,grams,barcode,brand,image_url,${MACRO_COLS}`).order("sort").order("created_at");
  return ((data ?? []) as Food[]).map((f) => ({ ...f, ...sumMacros([f]) }));
}

export async function loadFoodDay(supabase: SupabaseClient, today: string) {
  const from = addDays(today, -6);
  const [{ data: logs }, { data: week }, { data: drinks }, { data: gym }, { data: profile }] = await Promise.all([
    supabase.from("food_logs").select(`id,name,emoji,meal,kcal,at,grams,${MACRO_COLS}`).eq("day", today).order("at"),
    supabase.from("food_logs").select("day,kcal,protein_g").gte("day", from).lte("day", today),
    supabase.from("drink_logs").select("day,kcal").gte("day", from).lte("day", today).gt("kcal", 0),
    supabase.from("workouts").select("day").eq("done", true).gte("day", from).lte("day", today),
    supabase.from("profiles").select("calorie_goal,protein_goal_g,carbs_goal_g,fat_goal_g,fibre_goal_g,sugar_limit_g,salt_limit_g").maybeSingle(),
  ]);
  const list = ((logs ?? []) as FoodLog[]).map((l) => ({ ...l, ...sumMacros([l]) }));
  const macros = sumMacros(list);
  const goals: FoodGoals = {
    kcal: profile?.calorie_goal ?? 2000,
    protein: profile?.protein_goal_g ?? 0,
    carbs: profile?.carbs_goal_g ?? 0,
    fat: profile?.fat_goal_g ?? 0,
    fibre: profile?.fibre_goal_g ?? 30,
    sugar: profile?.sugar_limit_g ?? 0,
    salt: Number(profile?.salt_limit_g ?? 6),
  };
  const drinkKcal = (d: string) => (drinks ?? []).filter((r) => r.day === d).reduce((a, r) => a + r.kcal, 0);
  const food = list.reduce((a, l) => a + l.kcal, 0);
  return {
    logs: list,
    food,
    drinks: drinkKcal(today),
    kcal: food + drinkKcal(today),
    protein: Math.round(macros.protein_g),
    macros,
    goals,
    goal: profile?.calorie_goal ?? 2000,
    proteinGoal: profile?.protein_goal_g ?? 0,
    week: Array.from({ length: 7 }, (_, k) => {
      const d = addDays(today, k - 6);
      const kcal = (week ?? []).filter((w) => w.day === d).reduce((a, w) => a + w.kcal, 0) + drinkKcal(d);
      const protein = Math.round((week ?? []).filter((w) => w.day === d).reduce((a, w) => a + Number(w.protein_g), 0));
      return { day: d, kcal, protein, gym: (gym ?? []).some((g) => g.day === d) };
    }),
  };
}

/** Something eaten before, offered first in search so there's no "My foods" list to keep up. */
export type RecentFood = Macros & { key: string; name: string; emoji: string; kcal: number; grams: number | null; ref: string | null; portion: string | null; barcode: string | null; times: number };

export async function loadRecentFoods(supabase: SupabaseClient): Promise<RecentFood[]> {
  const since = new Date(Date.now() - 120 * 86400_000).toISOString();
  const { data } = await supabase.from("food_logs").select(`name,emoji,kcal,grams,ref,portion,barcode,at,${MACRO_COLS}`).gte("at", since).order("at", { ascending: false }).limit(400);
  const by = new Map<string, RecentFood>();
  for (const r of (data ?? []) as (RecentFood & { at: string })[]) {
    const key = (r.ref || r.name.trim().toLowerCase()).slice(0, 80);
    const cur = by.get(key);
    if (cur) { cur.times++; continue; }
    by.set(key, { ...r, ...sumMacros([r]), key, kcal: Number(r.kcal), grams: r.grams != null ? Number(r.grams) : null, times: 1 });
  }
  return [...by.values()].slice(0, 40);
}
