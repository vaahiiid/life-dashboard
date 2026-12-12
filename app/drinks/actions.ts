"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { str } from "@/lib/form";
import { londonToday } from "@/lib/dates";

function refresh() {
  revalidatePath("/drinks");
  revalidatePath("/");
  revalidatePath("/food");
}

function int(fd: FormData, k: string, min: number, max: number, fallback: number) {
  const n = Math.round(Number(str(fd, k)));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

/** Log one drink of a type. "times" lets you log half, one or two servings. */
export async function logDrink(fd: FormData) {
  const id = str(fd, "type_id");
  if (!id) return;
  const supabase = await createClient();
  const { data: t } = await supabase.from("drink_types").select("id,name,emoji,ml,water_pct,caffeine_mg,kcal").eq("id", id).maybeSingle();
  if (!t) return;
  const times = [0.5, 1, 1.5, 2].includes(Number(str(fd, "times"))) ? Number(str(fd, "times")) : 1;
  const ml = Math.round(t.ml * times);
  await supabase.from("drink_logs").insert({
    type_id: t.id, name: t.name, emoji: t.emoji, ml,
    water_ml: Math.round((ml * t.water_pct) / 100),
    caffeine_mg: Math.round(t.caffeine_mg * times),
    kcal: Math.round(t.kcal * times),
    day: londonToday(),
  });
  refresh();
}

export async function deleteLog(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("drink_logs").delete().eq("id", id);
  refresh();
}

function typeFields(fd: FormData) {
  return {
    name: str(fd, "name").slice(0, 40),
    emoji: (str(fd, "emoji") || "🥤").slice(0, 8),
    ml: int(fd, "ml", 10, 3000, 250),
    water_pct: int(fd, "water_pct", 0, 100, 100),
    caffeine_mg: int(fd, "caffeine_mg", 0, 1000, 0),
    kcal: int(fd, "kcal", 0, 2000, 0),
  };
}

export async function addType(fd: FormData) {
  const f = typeFields(fd);
  if (!f.name) return;
  const supabase = await createClient();
  await supabase.from("drink_types").insert({ ...f, sort: 100 });
  refresh();
}

export async function updateType(fd: FormData) {
  const id = str(fd, "id");
  const f = typeFields(fd);
  if (!id || !f.name) return;
  const supabase = await createClient();
  await supabase.from("drink_types").update({ ...f, sort: int(fd, "sort", 0, 999, 0) }).eq("id", id);
  refresh();
}

/** Hides a drink type; past drinks keep their history. */
export async function removeType(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("drink_types").update({ archived: true }).eq("id", id);
  refresh();
}

export async function restoreType(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("drink_types").update({ archived: false }).eq("id", id);
  refresh();
}

export async function saveDrinkGoals(fd: FormData) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return;
  await supabase
    .from("profiles")
    .update({ water_goal_ml: int(fd, "water_goal_ml", 250, 8000, 2000), caffeine_limit_mg: int(fd, "caffeine_limit_mg", 0, 2000, 400) })
    .eq("id", auth.claims.sub);
  refresh();
}
