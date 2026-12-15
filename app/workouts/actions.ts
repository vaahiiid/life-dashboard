"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { addDays, londonToday } from "@/lib/dates";
import { normaliseTemplate, SET_COLS, type SetRow, type TemplateItem } from "@/lib/gym";

const KINDS = ["gym", "crossfit", "other"];

function s(fd: FormData, k: string) {
  return String(fd.get(k) ?? "").trim();
}

function refresh() {
  revalidatePath("/workouts", "layout");
  revalidatePath("/");
  revalidatePath("/insights");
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
    .select("day,kind,notes,duration_min,template")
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

function minutes(fd: FormData) {
  const n = Number(s(fd, "duration_min"));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

function kindOf(fd: FormData) {
  const k = s(fd, "kind");
  return KINDS.includes(k) ? k : "gym";
}

export async function updateWorkout(fd: FormData) {
  const id = s(fd, "id");
  const day = s(fd, "day");
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
  const supabase = await createClient();
  await supabase
    .from("workouts")
    .update({ day, kind: kindOf(fd), notes: s(fd, "notes") || null, duration_min: minutes(fd), done: s(fd, "done") === "on" })
    .eq("id", id);
  refresh();
  redirect(`/workouts?week=${day}`);
}

export async function deleteWorkoutAndReturn(fd: FormData) {
  const id = s(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("workouts").delete().eq("id", id);
  refresh();
  redirect("/workouts");
}

/* ---------- My weekly plan (the repeating template the user controls) ---------- */

function weekday(fd: FormData) {
  const n = Number(s(fd, "weekday"));
  return n >= 1 && n <= 7 ? n : null;
}

function refreshPlan() {
  revalidatePath("/workouts/plan");
  revalidatePath("/workouts");
}

export async function addPlanItem(fd: FormData) {
  const wd = weekday(fd);
  if (!wd) return;
  const supabase = await createClient();
  await supabase.from("workout_plan").insert({ weekday: wd, kind: kindOf(fd), notes: s(fd, "notes") || null, duration_min: minutes(fd) });
  refreshPlan();
}

export async function updatePlanItem(fd: FormData) {
  const id = s(fd, "id");
  const wd = weekday(fd);
  if (!id || !wd) return;
  const supabase = await createClient();
  await supabase
    .from("workout_plan")
    .update({ weekday: wd, kind: kindOf(fd), notes: s(fd, "notes") || null, duration_min: minutes(fd) })
    .eq("id", id);
  refreshPlan();
}

export async function deletePlanItem(fd: FormData) {
  const id = s(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("workout_plan").delete().eq("id", id);
  refreshPlan();
}

/** Adds the user's weekly plan to the week starting `week` (Monday), skipping sessions already there. */
export async function fillWeekFromPlan(fd: FormData) {
  const week = s(fd, "week");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) return;
  const supabase = await createClient();
  const { data: plan } = await supabase.from("workout_plan").select("weekday,kind,notes,duration_min,template");
  const { data: existing } = await supabase
    .from("workouts")
    .select("day,kind")
    .gte("day", week)
    .lt("day", addDays(week, 7));
  const have = new Set((existing ?? []).map((w) => `${w.day}|${w.kind}`));
  const rows = (plan ?? [])
    .map((p) => ({ day: addDays(week, p.weekday - 1), kind: p.kind, notes: p.notes, duration_min: p.duration_min, template: p.template ?? [] }))
    .filter((w) => !have.has(`${w.day}|${w.kind}`));
  if (rows.length) await supabase.from("workouts").insert(rows);
  refresh();
}

/* ---------- Gym v2: sessions, sets, exercises (called from the app, not forms) ---------- */

const UUID = /^[0-9a-f-]{36}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const num = (v: unknown, min: number, max: number, dp = 0) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(",", "."));
  if (!Number.isFinite(n)) return null;
  const f = 10 ** dp;
  return Math.min(max, Math.max(min, Math.round(n * f) / f));
};

export async function createSession(input: { day: string; kind: string; notes?: string | null; template?: TemplateItem[]; start?: boolean }) {
  if (!DAY.test(input.day)) return null;
  const db = await createClient();
  const { data } = await db
    .from("workouts")
    .insert({ day: input.day, kind: KINDS.includes(input.kind) ? input.kind : "gym", notes: input.notes?.trim().slice(0, 80) || null, template: normaliseTemplate(input.template ?? []) })
    .select("id")
    .single();
  if (data?.id && input.start) await startSession(data.id);
  refresh();
  return data?.id ?? null;
}

/** The latest finished sets of an exercise (from before this session), for the "Previous" column. */
async function previousSets(db: Awaited<ReturnType<typeof createClient>>, exerciseId: string, notWorkout: string) {
  const { data } = await db
    .from("workout_sets")
    .select("workout_id,set_no,weight_kg,reps,seconds,distance_m,created_at")
    .eq("exercise_id", exerciseId)
    .eq("done", true)
    .neq("workout_id", notWorkout)
    .order("created_at", { ascending: false })
    .limit(30);
  const rows = data ?? [];
  const last = rows[0]?.workout_id;
  return rows.filter((r) => r.workout_id === last).sort((a, b) => a.set_no - b.set_no);
}

export async function startSession(id: string) {
  if (!UUID.test(id)) return;
  const db = await createClient();
  const { data: w } = await db.from("workouts").select("id,started_at,template").eq("id", id).maybeSingle();
  if (!w) return;
  if (!w.started_at) await db.from("workouts").update({ started_at: new Date().toISOString(), day: londonToday() }).eq("id", id);
  const { count } = await db.from("workout_sets").select("id", { count: "exact", head: true }).eq("workout_id", id);
  if (!count) {
    const rows: Record<string, unknown>[] = [];
    const template = normaliseTemplate(w.template);
    for (const [pos, t] of template.entries()) {
      const prev = await previousSets(db, t.exercise_id, id);
      for (let k = 1; k <= t.sets; k++) {
        const p = prev[k - 1] ?? prev[prev.length - 1];
        rows.push({ workout_id: id, exercise_id: t.exercise_id, position: pos, set_no: k, weight_kg: t.weight_kg ?? p?.weight_kg ?? null, reps: t.reps ?? p?.reps ?? null, seconds: p?.seconds ?? null, distance_m: p?.distance_m ?? null });
      }
    }
    if (rows.length) await db.from("workout_sets").insert(rows);
  }
  refresh();
}

export async function addExercise(workoutId: string, exerciseId: string, position: number): Promise<SetRow[]> {
  if (!UUID.test(workoutId) || !UUID.test(exerciseId)) return [];
  const db = await createClient();
  const prev = await previousSets(db, exerciseId, workoutId);
  const n = Math.max(1, Math.min(prev.length || 3, 8));
  const rows = Array.from({ length: n }, (_, k) => {
    const p = prev[k];
    return { workout_id: workoutId, exercise_id: exerciseId, position, set_no: k + 1, weight_kg: p?.weight_kg ?? null, reps: p?.reps ?? null, seconds: p?.seconds ?? null, distance_m: p?.distance_m ?? null };
  });
  const { data } = await db.from("workout_sets").insert(rows).select(SET_COLS);
  refresh();
  return (data ?? []) as SetRow[];
}

export async function addSet(workoutId: string, exerciseId: string, position: number, setNo: number, from?: Partial<SetRow>): Promise<SetRow | null> {
  if (!UUID.test(workoutId) || !UUID.test(exerciseId)) return null;
  const db = await createClient();
  const { data } = await db
    .from("workout_sets")
    .insert({ workout_id: workoutId, exercise_id: exerciseId, position, set_no: setNo, weight_kg: num(from?.weight_kg, 0, 1000, 2), reps: num(from?.reps, 0, 1000), seconds: num(from?.seconds, 0, 86400), distance_m: num(from?.distance_m, 0, 1000000, 1) })
    .select(SET_COLS)
    .single();
  refresh();
  return (data as SetRow) ?? null;
}

export async function patchSet(id: string, p: Partial<Pick<SetRow, "weight_kg" | "reps" | "seconds" | "distance_m" | "done" | "warmup">>) {
  if (!UUID.test(id)) return;
  const row: Record<string, unknown> = {};
  if ("weight_kg" in p) row.weight_kg = num(p.weight_kg, 0, 1000, 2);
  if ("reps" in p) row.reps = num(p.reps, 0, 1000);
  if ("seconds" in p) row.seconds = num(p.seconds, 0, 86400);
  if ("distance_m" in p) row.distance_m = num(p.distance_m, 0, 1000000, 1);
  if ("done" in p) row.done = !!p.done;
  if ("warmup" in p) row.warmup = !!p.warmup;
  const db = await createClient();
  await db.from("workout_sets").update(row).eq("id", id);
}

export async function deleteSet(id: string) {
  if (!UUID.test(id)) return;
  const db = await createClient();
  await db.from("workout_sets").delete().eq("id", id);
  refresh();
}

export async function removeExerciseFromSession(workoutId: string, exerciseId: string) {
  if (!UUID.test(workoutId) || !UUID.test(exerciseId)) return;
  const db = await createClient();
  await db.from("workout_sets").delete().eq("workout_id", workoutId).eq("exercise_id", exerciseId);
  refresh();
}

export type WorkoutPatch = Partial<{ day: string; kind: string; notes: string | null; comment: string | null; rpe: number | null; done: boolean; duration_min: number | null; wod_name: string | null; wod_type: string | null; wod_description: string | null; wod_score: string | null; wod_rx: boolean | null }>;

export async function patchWorkout(id: string, p: WorkoutPatch) {
  if (!UUID.test(id)) return;
  const row: Record<string, unknown> = {};
  if (p.day !== undefined && DAY.test(p.day)) row.day = p.day;
  if (p.kind !== undefined && KINDS.includes(p.kind)) row.kind = p.kind;
  for (const k of ["notes", "comment", "wod_name", "wod_description", "wod_score"] as const) if (p[k] !== undefined) row[k] = p[k] ? String(p[k]).slice(0, k === "wod_description" || k === "comment" ? 2000 : 80) : null;
  if (p.rpe !== undefined) row.rpe = num(p.rpe, 1, 10);
  if (p.duration_min !== undefined) row.duration_min = num(p.duration_min, 1, 600);
  if (p.wod_type !== undefined) row.wod_type = ["for_time", "amrap", "emom", "load", "reps", "other"].includes(String(p.wod_type)) ? p.wod_type : null;
  if (p.wod_rx !== undefined) row.wod_rx = p.wod_rx === null ? null : !!p.wod_rx;
  if (p.done !== undefined) row.done = !!p.done;
  const db = await createClient();
  if (Object.keys(row).length) await db.from("workouts").update(row).eq("id", id);
  refresh();
}

export async function finishSession(id: string, p: { rpe?: number | null; comment?: string | null }) {
  if (!UUID.test(id)) return;
  const db = await createClient();
  const { data: w } = await db.from("workouts").select("started_at,duration_min").eq("id", id).maybeSingle();
  const now = new Date();
  const mins = w?.started_at ? Math.max(1, Math.round((now.getTime() - new Date(w.started_at).getTime()) / 60000)) : w?.duration_min ?? null;
  await db.from("workouts").update({ done: true, finished_at: now.toISOString(), duration_min: Math.min(600, mins ?? 0) || null, rpe: num(p.rpe, 1, 10), comment: p.comment ? String(p.comment).slice(0, 2000) : null }).eq("id", id);
  // tidy: drop empty sets that were never ticked
  await db.from("workout_sets").delete().eq("workout_id", id).eq("done", false).is("weight_kg", null).is("reps", null).is("seconds", null).is("distance_m", null);
  refresh();
}

export async function removeSession(id: string) {
  if (!UUID.test(id)) return;
  const db = await createClient();
  await db.from("workouts").delete().eq("id", id);
  refresh();
}

export async function saveExercise(e: { id?: string; name: string; muscle: string; measure: string; archived?: boolean }) {
  const name = String(e.name ?? "").trim().slice(0, 60);
  if (!name) return null;
  const row = {
    name,
    muscle: ["chest", "back", "legs", "shoulders", "arms", "core", "full_body", "cardio"].includes(e.muscle) ? e.muscle : "full_body",
    measure: ["weight_reps", "reps", "time", "distance"].includes(e.measure) ? e.measure : "weight_reps",
    ...(typeof e.archived === "boolean" ? { archived: e.archived } : {}),
  };
  const db = await createClient();
  if (e.id && UUID.test(e.id)) {
    await db.from("exercises").update(row).eq("id", e.id);
    refresh();
    return e.id;
  }
  const { data } = await db.from("exercises").insert(row).select("id").single();
  refresh();
  return data?.id ?? null;
}

export async function savePlanSession(p: { id?: string; weekday: number; kind: string; notes: string | null; duration_min: number | null; template: TemplateItem[] }) {
  const wd = Math.round(Number(p.weekday));
  if (!(wd >= 1 && wd <= 7)) return null;
  const row = { weekday: wd, kind: KINDS.includes(p.kind) ? p.kind : "gym", notes: p.notes?.trim().slice(0, 80) || null, duration_min: num(p.duration_min, 5, 600), template: normaliseTemplate(p.template) };
  const db = await createClient();
  if (p.id && UUID.test(p.id)) {
    await db.from("workout_plan").update(row).eq("id", p.id);
    refreshPlan();
    return p.id;
  }
  const { data } = await db.from("workout_plan").insert(row).select("id").single();
  refreshPlan();
  return data?.id ?? null;
}

export async function removePlanSession(id: string) {
  if (!UUID.test(id)) return;
  const db = await createClient();
  await db.from("workout_plan").delete().eq("id", id);
  refreshPlan();
}

// ---- Gym v3: scores per movement and the typed weekly plan ----

const SCORE_KINDS = ["weight", "reps", "time", "distance", "calories", "rounds"];

/** Mark the day's session as done (creating one if there is none), so Today, Calendar and Insights count it. */
async function markDayDone(db: Awaited<ReturnType<typeof createClient>>, day: string) {
  const { data } = await db.from("workouts").select("id,done").eq("day", day).order("created_at").limit(1);
  if (data?.length) {
    if (!data[0].done) await db.from("workouts").update({ done: true }).eq("id", data[0].id);
    return;
  }
  const wd = new Date(`${day}T12:00:00Z`).getUTCDay() || 7;
  const { data: plan } = await db.from("workout_plan").select("kind,notes").eq("weekday", wd).limit(1);
  const p = plan?.[0];
  await db.from("workouts").insert({ day, kind: p?.kind ?? "gym", notes: p?.notes?.split("\n")[0].slice(0, 80) || null, done: true });
}

/** Limits for each number one gym log can hold. */
const METRIC_LIMITS: Record<string, [number, number, number]> = {
  weight: [0, 2000, 2], reps: [0, 100000, 0], sets: [1, 100, 0], time: [0, 360000, 0],
  distance: [0, 1000000, 1], calories: [0, 100000, 0], rounds: [0, 10000, 0], extra: [0, 10000, 0],
};
const MAIN_ORDER = ["weight", "rounds", "time", "distance", "calories", "reps"];

/** Save one log. It can hold several numbers at once (weight + reps + time …). */
export async function saveScore(p: { exercise_id: string; day: string; metrics: Record<string, number | null | undefined>; note?: string | null }) {
  if (!UUID.test(p.exercise_id) || !DAY.test(p.day) || !p.metrics || typeof p.metrics !== "object") return null;
  const metrics: Record<string, number> = {};
  for (const [k, [min, max, dp]] of Object.entries(METRIC_LIMITS)) {
    const v = num(p.metrics[k] ?? null, min, max, dp);
    if (v != null) metrics[k] = v;
  }
  const main = MAIN_ORDER.find((k) => metrics[k] != null);
  if (!main || !SCORE_KINDS.includes(main)) return null;
  const row = {
    exercise_id: p.exercise_id, day: p.day, kind: main, value: metrics[main],
    reps: main === "weight" ? metrics.reps ?? null : main === "rounds" ? metrics.extra ?? null : null,
    sets: metrics.sets ?? null,
    note: p.note?.trim().slice(0, 300) || null,
    metrics,
  };
  const db = await createClient();
  const { data, error } = await db.from("gym_scores").insert(row).select("id,created_at").single();
  if (error || !data) return null;
  await markDayDone(db, p.day);
  refresh();
  return { ...(data as { id: string; created_at: string }), metrics };
}

export async function removeScore(id: string) {
  if (!UUID.test(id)) return;
  const db = await createClient();
  await db.from("gym_scores").delete().eq("id", id);
  refresh();
}

/** Set (or clear, with empty text) the plan for one weekday. */
export async function savePlanDay(p: { weekday: number; kind: string; notes: string }) {
  const wd = Math.round(Number(p.weekday));
  if (!(wd >= 1 && wd <= 7)) return;
  const notes = String(p.notes ?? "").trim().slice(0, 2000);
  const db = await createClient();
  await db.from("workout_plan").delete().eq("weekday", wd);
  if (notes && p.kind !== "rest") {
    await db.from("workout_plan").insert({ weekday: wd, kind: KINDS.includes(p.kind) ? p.kind : "gym", notes });
  }
  refreshPlan();
}

/** Replace the whole weekly plan (from a pasted or uploaded week). */
export async function replacePlan(days: { weekday: number; kind: string; notes: string }[]) {
  const rows = (Array.isArray(days) ? days : [])
    .map((d) => ({ weekday: Math.round(Number(d.weekday)), kind: String(d.kind), notes: String(d.notes ?? "").trim().slice(0, 2000) }))
    .filter((d) => d.weekday >= 1 && d.weekday <= 7 && d.notes && d.kind !== "rest")
    .map((d) => ({ ...d, kind: KINDS.includes(d.kind) ? d.kind : "gym" }));
  const db = await createClient();
  await db.from("workout_plan").delete().gte("weekday", 1);
  if (rows.length) await db.from("workout_plan").insert(rows);
  refreshPlan();
}
