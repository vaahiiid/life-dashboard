"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { str } from "@/lib/form";

function refresh() {
  revalidatePath("/habits");
  revalidatePath("/");
}

/** Tick or untick a habit for one day. */
export async function toggleHabit(fd: FormData) {
  const id = str(fd, "id");
  const day = str(fd, "day");
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
  const supabase = await createClient();
  if (str(fd, "done") === "true") {
    await supabase.from("habit_checks").upsert({ habit_id: id, day, status: "done", count: null, updated_at: new Date().toISOString() }, { onConflict: "habit_id,day" });
  } else {
    await supabase.from("habit_checks").delete().match({ habit_id: id, day });
  }
  refresh();
}

// ---------- Habits v2 (called from the client) ----------

const UUID = /^[0-9a-f-]{36}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export type HabitInput = {
  id?: string; title: string; emoji: string | null; color: string | null; link: string | null; weekdays: number[]; minutes: number | null;
  notes: string | null; target: number; unit: string | null; times_per_week: number | null; time_of_day: string; identity: string | null; archived?: boolean;
};

export async function saveHabit(h: HabitInput) {
  const title = String(h.title ?? "").trim().slice(0, 80);
  if (!title) return null;
  const days = [...new Set((h.weekdays ?? []).map(Number).filter((d) => d >= 1 && d <= 7))].sort();
  const lnk = String(h.link ?? "").trim();
  const target = Number(h.target);
  const tpw = Number(h.times_per_week);
  const row = {
    title,
    emoji: h.emoji ? String(h.emoji).slice(0, 16) : null,
    color: /^#[0-9a-f]{6}$/i.test(h.color ?? "") ? h.color : null,
    link: /^https?:\/\/\S+$/i.test(lnk) ? lnk : null,
    weekdays: days.length ? days : [1, 2, 3, 4, 5, 6, 7],
    minutes: Number(h.minutes) > 0 ? Math.round(Number(h.minutes)) : null,
    notes: h.notes?.trim().slice(0, 500) || null,
    target: target > 0 && target <= 100000 ? Math.round(target * 100) / 100 : 1,
    unit: h.unit?.trim().slice(0, 20) || null,
    times_per_week: tpw >= 1 && tpw <= 7 ? Math.round(tpw) : null,
    time_of_day: ["morning", "afternoon", "evening", "anytime"].includes(h.time_of_day) ? h.time_of_day : "anytime",
    identity: h.identity?.trim().slice(0, 120) || null,
    ...(typeof h.archived === "boolean" ? { archived: h.archived } : {}),
  };
  const supabase = await createClient();
  if (h.id && UUID.test(h.id)) {
    const { error } = await supabase.from("habits").update(row).eq("id", h.id);
    refresh();
    return error ? null : h.id;
  }
  const { data } = await supabase.from("habits").insert(row).select("id,created_at").single();
  refresh();
  return data?.id ?? null;
}

export async function setArchived(id: string, archived: boolean) {
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  await supabase.from("habits").update({ archived }).eq("id", id);
  refresh();
}

export async function removeHabit(id: string) {
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  await supabase.from("habits").delete().eq("id", id);
  refresh();
}

/** Set one day's check: done, partial progress (count), skip (rest day), or null to clear. */
export async function setCheck(habitId: string, day: string, c: { status: "done" | "partial" | "skip"; count?: number | null; note?: string | null } | null) {
  if (!UUID.test(habitId) || !DAY.test(day)) return false;
  const supabase = await createClient();
  if (!c) {
    await supabase.from("habit_checks").delete().match({ habit_id: habitId, day });
  } else {
    const status = ["done", "partial", "skip"].includes(c.status) ? c.status : "done";
    const count = Number(c.count);
    await supabase.from("habit_checks").upsert(
      { habit_id: habitId, day, status, count: count > 0 ? Math.round(count * 100) / 100 : null, note: c.note?.trim().slice(0, 300) || null, updated_at: new Date().toISOString() },
      { onConflict: "habit_id,day" },
    );
  }
  revalidatePath("/");
  revalidatePath("/insights");
  return true;
}

export async function reorderHabits(ids: string[]) {
  const supabase = await createClient();
  await Promise.all(ids.filter((id) => UUID.test(id)).map((id, i) => supabase.from("habits").update({ sort: i }).eq("id", id)));
  revalidatePath("/habits");
}
