"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { str } from "@/lib/form";
import { londonToday } from "@/lib/dates";
import { MEALS, mealNow, NUTRIENTS, type Macros } from "@/lib/food";

function refresh() {
  revalidatePath("/food");
  revalidatePath("/insights");
  revalidatePath("/");
}

function num(fd: FormData, k: string, min: number, max: number, fallback: number, dp = 0) {
  const n = Number(str(fd, k).replace(",", "."));
  if (!Number.isFinite(n)) return fallback;
  const f = 10 ** dp;
  return Math.min(max, Math.max(min, Math.round(n * f) / f));
}

/** Read every nutrient field from a form (blank = 0). */
function macros(fd: FormData): Macros {
  const out = {} as Macros;
  for (const n of NUTRIENTS) out[n.key] = num(fd, n.key, 0, n.key === "salt_g" ? 100 : 1000, 0, n.key === "salt_g" ? 2 : 1);
  return out;
}
const MACRO_COLS = NUTRIENTS.map((n) => n.key).join(",");

function meal(fd: FormData) {
  const m = str(fd, "meal");
  return (MEALS as readonly string[]).includes(m) ? m : mealNow();
}

/** One tap on a saved food. "times" logs half, one, or two portions. */
export async function logFood(fd: FormData) {
  const id = str(fd, "food_id");
  if (!id) return;
  const supabase = await createClient();
  const { data } = await supabase.from("foods").select(`id,name,emoji,kcal,grams,barcode,${MACRO_COLS}`).eq("id", id).maybeSingle();
  const f = data as unknown as (Record<string, unknown> & { id: string; name: string; emoji: string; kcal: number; grams: number | null; barcode: string | null }) | null;
  if (!f) return;
  const times = [0.5, 1, 1.5, 2].includes(Number(str(fd, "times"))) ? Number(str(fd, "times")) : 1;
  const scaled = {} as Macros;
  for (const n of NUTRIENTS) scaled[n.key] = Math.round(Number(f[n.key] ?? 0) * times * 100) / 100;
  await supabase.from("food_logs").insert({
    food_id: f.id, name: f.name, emoji: f.emoji, meal: meal(fd), kcal: Math.round(f.kcal * times), ...scaled,
    grams: f.grams ? Math.round(Number(f.grams) * times * 10) / 10 : null, barcode: f.barcode, day: londonToday(),
  });
  refresh();
}

/** Type in anything (or pick from the food search). Optionally keep it in My foods. */
export async function quickAdd(fd: FormData) {
  const name = str(fd, "name").slice(0, 80);
  const kcal = num(fd, "kcal", 0, 5000, 0);
  if (!name && !kcal) return;
  const m = macros(fd);
  const emoji = (str(fd, "emoji") || "🍽️").slice(0, 8);
  const grams = num(fd, "grams", 0, 5000, 0, 1) || null;
  const barcode = str(fd, "barcode").replace(/\D/g, "").slice(0, 20) || null;
  const image = str(fd, "image_url");
  const supabase = await createClient();
  let foodId: string | null = null;
  if (str(fd, "save") === "on" && name) {
    const { data } = await supabase.from("foods").insert({
      name, emoji, kcal, ...m, grams, barcode, brand: str(fd, "brand").slice(0, 60) || null,
      image_url: /^https:\/\/images\.openfoodfacts\.org\//.test(image) ? image.slice(0, 300) : null,
      portion: str(fd, "portion").slice(0, 40) || null, sort: 100,
    }).select("id").single();
    foodId = data?.id ?? null;
  }
  await supabase.from("food_logs").insert({ food_id: foodId, name: name || "Quick add", emoji, meal: meal(fd), kcal, ...m, grams, barcode, day: londonToday() });
  refresh();
}

export async function deleteFoodLog(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("food_logs").delete().eq("id", id);
  refresh();
}

export async function updateFood(fd: FormData) {
  const id = str(fd, "id");
  const name = str(fd, "name").slice(0, 80);
  if (!id || !name) return;
  const supabase = await createClient();
  await supabase.from("foods").update({
    name, emoji: (str(fd, "emoji") || "🍽️").slice(0, 8), portion: str(fd, "portion").slice(0, 40) || null,
    kcal: num(fd, "kcal", 0, 5000, 0), ...macros(fd), sort: num(fd, "sort", 0, 999, 0),
  }).eq("id", id);
  refresh();
}

export async function removeFood(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("foods").update({ archived: true }).eq("id", id);
  refresh();
}

export async function restoreFood(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("foods").update({ archived: false }).eq("id", id);
  refresh();
}

export async function saveFoodGoals(fd: FormData) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return;
  await supabase.from("profiles").update({
    calorie_goal: num(fd, "calorie_goal", 800, 6000, 2000),
    protein_goal_g: num(fd, "protein_goal_g", 0, 400, 0),
    carbs_goal_g: num(fd, "carbs_goal_g", 0, 1000, 0),
    fat_goal_g: num(fd, "fat_goal_g", 0, 500, 0),
    fibre_goal_g: num(fd, "fibre_goal_g", 0, 200, 30),
    sugar_limit_g: num(fd, "sugar_limit_g", 0, 500, 0),
    salt_limit_g: num(fd, "salt_limit_g", 0, 50, 6, 1),
  }).eq("id", auth.claims.sub);
  refresh();
}
