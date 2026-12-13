"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { str } from "@/lib/form";
import { londonToday } from "@/lib/dates";
import { DRINK_LIBRARY, drinkAmounts } from "@/lib/drinks";

function refresh() {
  revalidatePath("/drinks");
  revalidatePath("/drinks/history");
  revalidatePath("/");
  revalidatePath("/food");
}

function int(fd: FormData, k: string, min: number, max: number, fallback: number) {
  const n = Math.round(Number(str(fd, k)));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function dec(fd: FormData, k: string, min: number, max: number, fallback: number) {
  const n = Number(str(fd, k).replace(",", "."));
  return Number.isFinite(n) && str(fd, k) !== "" ? Math.min(max, Math.max(min, Math.round(n * 10) / 10)) : fallback;
}

/** Log one drink: a type, an amount in ml (from a cup, a bottle or typed in), and decaf or not. */
export async function logDrink(fd: FormData): Promise<string | null> {
  const id = str(fd, "type_id");
  if (!id) return null;
  const supabase = await createClient();
  const { data: t } = await supabase.from("drink_types").select("id,name,emoji,ml,water_pct,caffeine_per_100ml,kcal_per_100ml,decaf_option,decaf_per_100ml").eq("id", id).maybeSingle();
  if (!t) return null;
  const ml = int(fd, "ml", 1, 5000, t.ml);
  const decaf = str(fd, "decaf") === "1" && t.decaf_option;
  const { data } = await supabase
    .from("drink_logs")
    .insert({
      type_id: t.id, name: decaf ? `${t.name} (decaf)` : t.name, emoji: t.emoji, ml, decaf,
      ...drinkAmounts(t, ml, decaf),
      day: londonToday(),
    })
    .select("id")
    .single();
  refresh();
  return data?.id ?? null;
}

export async function deleteLog(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("drink_logs").delete().eq("id", id);
  refresh();
}

function typeFields(fd: FormData) {
  const ml = int(fd, "ml", 10, 3000, 250);
  const caffeine_per_100ml = dec(fd, "caffeine_per_100ml", 0, 500, 0);
  const kcal_per_100ml = dec(fd, "kcal_per_100ml", 0, 1000, 0);
  return {
    name: str(fd, "name").slice(0, 40),
    emoji: (str(fd, "emoji") || "🥤").slice(0, 8),
    ml,
    water_pct: int(fd, "water_pct", 0, 100, 100),
    caffeine_per_100ml,
    kcal_per_100ml,
    decaf_option: str(fd, "decaf_option") === "on",
    // Older columns: the amount in one usual size.
    caffeine_mg: Math.round((ml * caffeine_per_100ml) / 100),
    kcal: Math.round((ml * kcal_per_100ml) / 100),
  };
}

/** Adds a drink from the researched list (its numbers can be changed after). */
export async function addFromLibrary(fd: FormData) {
  const d = DRINK_LIBRARY.find((x) => x.name === str(fd, "name"));
  if (!d) return;
  const supabase = await createClient();
  const { note: _n, ...row } = d;
  void _n;
  await supabase.from("drink_types").insert({ ...row, caffeine_mg: Math.round((d.ml * d.caffeine_per_100ml) / 100), kcal: Math.round((d.ml * d.kcal_per_100ml) / 100), sort: 50 });
  refresh();
}

function sizeFields(fd: FormData) {
  const unit = str(fd, "unit");
  const raw = Number(str(fd, "amount").replace(",", "."));
  const ml = Number.isFinite(raw) && raw > 0 ? Math.round(unit === "l" ? raw * 1000 : raw) : 0;
  return { name: str(fd, "name").slice(0, 30), emoji: (str(fd, "emoji") || "🥤").slice(0, 8), ml: Math.min(5000, Math.max(5, ml)), valid: ml > 0 };
}

export async function addSize(fd: FormData) {
  const { valid, ...f } = sizeFields(fd);
  if (!valid) return;
  const supabase = await createClient();
  await supabase.from("drink_sizes").insert({ ...f, name: f.name || `${f.ml} ml`, sort: 50 });
  refresh();
}

export async function updateSize(fd: FormData) {
  const id = str(fd, "id");
  const { valid, ...f } = sizeFields(fd);
  if (!id || !valid) return;
  const supabase = await createClient();
  await supabase.from("drink_sizes").update({ ...f, name: f.name || `${f.ml} ml`, sort: int(fd, "sort", 0, 999, 0) }).eq("id", id);
  refresh();
}

export async function removeSize(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("drink_sizes").update({ archived: true }).eq("id", id);
  refresh();
}

export async function restoreSize(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("drink_sizes").update({ archived: false }).eq("id", id);
  refresh();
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
