"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { str } from "@/lib/form";
import { londonToday } from "@/lib/dates";
import { MEALS, mealNow } from "@/lib/food";

function refresh() {
  revalidatePath("/food");
  revalidatePath("/");
}

function num(fd: FormData, k: string, min: number, max: number, fallback: number, dp = 0) {
  const n = Number(str(fd, k).replace(",", "."));
  if (!Number.isFinite(n)) return fallback;
  const f = 10 ** dp;
  return Math.min(max, Math.max(min, Math.round(n * f) / f));
}

function meal(fd: FormData) {
  const m = str(fd, "meal");
  return (MEALS as readonly string[]).includes(m) ? m : mealNow();
}

/** One tap on a saved food. "times" logs half, one, or two portions. */
export async function logFood(fd: FormData) {
  const id = str(fd, "food_id");
  if (!id) return;
  const supabase = await createClient();
  const { data: f } = await supabase.from("foods").select("id,name,emoji,kcal,protein_g").eq("id", id).maybeSingle();
  if (!f) return;
  const times = [0.5, 1, 1.5, 2].includes(Number(str(fd, "times"))) ? Number(str(fd, "times")) : 1;
  await supabase.from("food_logs").insert({
    food_id: f.id, name: f.name, emoji: f.emoji, meal: meal(fd),
    kcal: Math.round(f.kcal * times), protein_g: Math.round(Number(f.protein_g) * times * 10) / 10, day: londonToday(),
  });
  refresh();
}

/** Type in anything (or pick from the food search). Optionally keep it in My foods. */
export async function quickAdd(fd: FormData) {
  const name = str(fd, "name").slice(0, 80);
  const kcal = num(fd, "kcal", 0, 5000, 0);
  if (!name && !kcal) return;
  const protein = num(fd, "protein_g", 0, 500, 0, 1);
  const emoji = (str(fd, "emoji") || "🍽️").slice(0, 8);
  const supabase = await createClient();
  let foodId: string | null = null;
  if (str(fd, "save") === "on" && name) {
    const { data } = await supabase.from("foods").insert({ name, emoji, kcal, protein_g: protein, portion: str(fd, "portion").slice(0, 40) || null, sort: 100 }).select("id").single();
    foodId = data?.id ?? null;
  }
  await supabase.from("food_logs").insert({ food_id: foodId, name: name || "Quick add", emoji, meal: meal(fd), kcal, protein_g: protein, day: londonToday() });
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
    kcal: num(fd, "kcal", 0, 5000, 0), protein_g: num(fd, "protein_g", 0, 500, 0, 1), sort: num(fd, "sort", 0, 999, 0),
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
  await supabase.from("profiles").update({ calorie_goal: num(fd, "calorie_goal", 800, 6000, 2000), protein_goal_g: num(fd, "protein_goal_g", 0, 400, 0) }).eq("id", auth.claims.sub);
  refresh();
}
