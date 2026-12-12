"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { addDays } from "@/lib/dates";

const KINDS = ["gym", "crossfit", "other"];

function s(fd: FormData, k: string) {
  return String(fd.get(k) ?? "").trim();
}

function refresh() {
  revalidatePath("/workouts");
  revalidatePath("/");
}

export async function addWorkout(fd: FormData) {
  const day = s(fd, "day");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
  const kind = s(fd, "kind");
  const duration = Number(s(fd, "duration_min"));
  const supabase = await createClient();
  await supabase.from("workouts").insert({
    day,
    kind: KINDS.includes(kind) ? kind : "gym",
    notes: s(fd, "notes") || null,
    duration_min: Number.isFinite(duration) && duration > 0 ? Math.round(duration) : null,
  });
  refresh();
}

export async function toggleWorkout(fd: FormData) {
  const id = s(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("workouts").update({ done: s(fd, "done") === "true" }).eq("id", id);
  refresh();
}

export async function deleteWorkout(fd: FormData) {
  const id = s(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("workouts").delete().eq("id", id);
  refresh();
}

/** Copies last week's plan (not its done ticks) into the week starting `week`. */
export async function copyLastWeek(fd: FormData) {
  const week = s(fd, "week");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) return;
  const supabase = await createClient();
  const { data: prev } = await supabase
    .from("workouts")
    .select("day,kind,notes,duration_min")
    .gte("day", addDays(week, -7))
    .lt("day", week);
  const { data: existing } = await supabase
    .from("workouts")
    .select("day,kind")
    .gte("day", week)
    .lt("day", addDays(week, 7));
  const have = new Set((existing ?? []).map((w) => `${w.day}|${w.kind}`));
  const rows = (prev ?? [])
    .map((w) => ({ ...w, day: addDays(w.day, 7) }))
    .filter((w) => !have.has(`${w.day}|${w.kind}`));
  if (rows.length) await supabase.from("workouts").insert(rows);
  refresh();
}
