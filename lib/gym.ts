import type { SupabaseClient } from "@supabase/supabase-js";

export const MUSCLES = [
  { id: "chest", label: "Chest", color: "#f04438" },
  { id: "back", label: "Back", color: "#465fff" },
  { id: "legs", label: "Legs", color: "#12b76a" },
  { id: "shoulders", label: "Shoulders", color: "#f79009" },
  { id: "arms", label: "Arms", color: "#ee46bc" },
  { id: "core", label: "Core", color: "#eab308" },
  { id: "full_body", label: "Full body", color: "#7a5af8" },
  { id: "cardio", label: "Cardio", color: "#0ba5ec" },
] as const;
export type Muscle = (typeof MUSCLES)[number]["id"];
export const MUSCLE: Record<string, { label: string; color: string }> = Object.fromEntries(MUSCLES.map((m) => [m.id, m]));

export const MEASURES = [
  { id: "weight_reps", label: "Weight × reps" },
  { id: "reps", label: "Reps only" },
  { id: "time", label: "Time" },
  { id: "distance", label: "Distance" },
] as const;
export type Measure = (typeof MEASURES)[number]["id"];

export const KINDS = [
  { id: "gym", label: "Gym", emoji: "🏋️", color: "#12b76a" },
  { id: "crossfit", label: "CrossFit", emoji: "🔥", color: "#f04438" },
  { id: "other", label: "Other", emoji: "🏃", color: "#0ba5ec" },
] as const;
export const KIND: Record<string, { label: string; emoji: string; color: string }> = Object.fromEntries(KINDS.map((k) => [k.id, k]));

export type Exercise = { id: string; name: string; muscle: Muscle; measure: Measure; archived: boolean };
export type SetRow = { id: string; workout_id: string; exercise_id: string; position: number; set_no: number; weight_kg: number | null; reps: number | null; seconds: number | null; distance_m: number | null; warmup: boolean; done: boolean };
export type TemplateItem = { exercise_id: string; sets: number; reps: number | null; weight_kg: number | null };
export type Workout = {
  id: string; day: string; kind: string; done: boolean; notes: string | null; duration_min: number | null;
  started_at: string | null; finished_at: string | null; rpe: number | null; comment: string | null;
  wod_name: string | null; wod_type: string | null; wod_description: string | null; wod_score: string | null; wod_rx: boolean | null;
  template: TemplateItem[];
};
export const WORKOUT_COLS = "id,day,kind,done,notes,duration_min,started_at,finished_at,rpe,comment,wod_name,wod_type,wod_description,wod_score,wod_rx,template";
export const SET_COLS = "id,workout_id,exercise_id,position,set_no,weight_kg,reps,seconds,distance_m,warmup,done";

/** A common starting library the user can rename, hide or add to. */
export const STARTER_EXERCISES: { name: string; muscle: Muscle; measure: Measure }[] = [
  { name: "Back squat", muscle: "legs", measure: "weight_reps" },
  { name: "Front squat", muscle: "legs", measure: "weight_reps" },
  { name: "Deadlift", muscle: "back", measure: "weight_reps" },
  { name: "Romanian deadlift", muscle: "legs", measure: "weight_reps" },
  { name: "Bench press", muscle: "chest", measure: "weight_reps" },
  { name: "Incline dumbbell press", muscle: "chest", measure: "weight_reps" },
  { name: "Overhead press", muscle: "shoulders", measure: "weight_reps" },
  { name: "Push press", muscle: "shoulders", measure: "weight_reps" },
  { name: "Dumbbell shoulder press", muscle: "shoulders", measure: "weight_reps" },
  { name: "Lateral raise", muscle: "shoulders", measure: "weight_reps" },
  { name: "Barbell row", muscle: "back", measure: "weight_reps" },
  { name: "Lat pulldown", muscle: "back", measure: "weight_reps" },
  { name: "Seated cable row", muscle: "back", measure: "weight_reps" },
  { name: "Pull-up", muscle: "back", measure: "reps" },
  { name: "Chin-up", muscle: "back", measure: "reps" },
  { name: "Bicep curl", muscle: "arms", measure: "weight_reps" },
  { name: "Tricep pushdown", muscle: "arms", measure: "weight_reps" },
  { name: "Dips", muscle: "arms", measure: "reps" },
  { name: "Leg press", muscle: "legs", measure: "weight_reps" },
  { name: "Walking lunge", muscle: "legs", measure: "weight_reps" },
  { name: "Leg curl", muscle: "legs", measure: "weight_reps" },
  { name: "Leg extension", muscle: "legs", measure: "weight_reps" },
  { name: "Hip thrust", muscle: "legs", measure: "weight_reps" },
  { name: "Calf raise", muscle: "legs", measure: "weight_reps" },
  { name: "Plank", muscle: "core", measure: "time" },
  { name: "Sit-up", muscle: "core", measure: "reps" },
  { name: "Toes-to-bar", muscle: "core", measure: "reps" },
  { name: "Push-up", muscle: "chest", measure: "reps" },
  { name: "Power clean", muscle: "full_body", measure: "weight_reps" },
  { name: "Clean and jerk", muscle: "full_body", measure: "weight_reps" },
  { name: "Snatch", muscle: "full_body", measure: "weight_reps" },
  { name: "Thruster", muscle: "full_body", measure: "weight_reps" },
  { name: "Kettlebell swing", muscle: "full_body", measure: "weight_reps" },
  { name: "Wall ball", muscle: "full_body", measure: "weight_reps" },
  { name: "Box jump", muscle: "legs", measure: "reps" },
  { name: "Burpee", muscle: "full_body", measure: "reps" },
  { name: "Double-under", muscle: "cardio", measure: "reps" },
  { name: "Handstand push-up", muscle: "shoulders", measure: "reps" },
  { name: "Muscle-up", muscle: "full_body", measure: "reps" },
  { name: "Row (erg)", muscle: "cardio", measure: "distance" },
  { name: "Run", muscle: "cardio", measure: "distance" },
  { name: "Assault bike", muscle: "cardio", measure: "time" },
  { name: "Ski erg", muscle: "cardio", measure: "distance" },
];

/** Well-known CrossFit benchmark workouts (weights men/women). */
export const BENCHMARK_WODS: { name: string; type: WodType; text: string }[] = [
  { name: "Fran", type: "for_time", text: "21-15-9: thrusters (43/30 kg), pull-ups" },
  { name: "Grace", type: "for_time", text: "30 clean and jerks (61/43 kg)" },
  { name: "Isabel", type: "for_time", text: "30 snatches (61/43 kg)" },
  { name: "Helen", type: "for_time", text: "3 rounds: 400 m run, 21 kettlebell swings (24/16 kg), 12 pull-ups" },
  { name: "Diane", type: "for_time", text: "21-15-9: deadlifts (102/70 kg), handstand push-ups" },
  { name: "Annie", type: "for_time", text: "50-40-30-20-10: double-unders, sit-ups" },
  { name: "Karen", type: "for_time", text: "150 wall balls (9/6 kg)" },
  { name: "Jackie", type: "for_time", text: "1000 m row, 50 thrusters (20/15 kg), 30 pull-ups" },
  { name: "Cindy", type: "amrap", text: "20 min AMRAP: 5 pull-ups, 10 push-ups, 15 air squats" },
  { name: "DT", type: "for_time", text: "5 rounds: 12 deadlifts, 9 hang power cleans, 6 push jerks (70/47 kg)" },
  { name: "Murph", type: "for_time", text: "1 mile run, 100 pull-ups, 200 push-ups, 300 air squats, 1 mile run (vest 9/6 kg)" },
];

export const WOD_TYPES = [
  { id: "for_time", label: "For time", hint: "mm:ss", better: "lower" },
  { id: "amrap", label: "AMRAP", hint: "rounds + reps, e.g. 12+5", better: "higher" },
  { id: "load", label: "Heaviest load", hint: "kg", better: "higher" },
  { id: "reps", label: "Total reps", hint: "reps", better: "higher" },
  { id: "emom", label: "EMOM", hint: "how it went", better: "none" },
  { id: "other", label: "Other", hint: "your score", better: "none" },
] as const;
export type WodType = (typeof WOD_TYPES)[number]["id"];

/** Turn a WOD score into a number for comparing (seconds, rounds*1000+reps, kg, reps). */
export function wodValue(type: string | null, score: string | null): number | null {
  if (!score) return null;
  const s = score.trim();
  if (type === "for_time") {
    const m = s.match(/^(\d{1,3}):(\d{2})(?::(\d{2}))?$/);
    if (m) return m[3] ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : Number(m[1]) * 60 + Number(m[2]);
    return null;
  }
  if (type === "amrap") {
    const m = s.match(/^(\d+)\s*(?:\+\s*(\d+))?/);
    return m ? Number(m[1]) * 1000 + Number(m[2] ?? 0) : null;
  }
  const n = Number(s.replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Estimated one-rep max (Epley). Only for 1–12 reps, where it is reasonable. */
export function e1rm(weight: number | null, reps: number | null) {
  if (!weight || !reps || reps < 1 || reps > 12) return null;
  return reps === 1 ? weight : Math.round(weight * (1 + reps / 30) * 10) / 10;
}

export function setVolume(s: Pick<SetRow, "weight_kg" | "reps" | "done" | "warmup">) {
  return s.done && !s.warmup ? Number(s.weight_kg ?? 0) * Number(s.reps ?? 0) : 0;
}

export function fmtSeconds(sec: number) {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

export function mondayOf(isoDate: string) {
  const dow = new Date(`${isoDate}T12:00:00Z`).getUTCDay();
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + (dow === 0 ? -6 : 1 - dow));
  return d.toISOString().slice(0, 10);
}

/** The user's exercises, adding the starter library on first visit. */
export async function loadExercises(db: SupabaseClient): Promise<Exercise[]> {
  const { data } = await db.from("exercises").select("id,name,muscle,measure,archived").order("name");
  if (data && data.length) return data as Exercise[];
  const { data: made } = await db.from("exercises").insert(STARTER_EXERCISES).select("id,name,muscle,measure,archived");
  return ((made ?? []) as Exercise[]).sort((a, b) => a.name.localeCompare(b.name));
}

export function normaliseTemplate(v: unknown): TemplateItem[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x) => x && typeof x.exercise_id === "string")
    .slice(0, 30)
    .map((x) => ({
      exercise_id: String(x.exercise_id),
      sets: Math.max(1, Math.min(20, Math.round(Number(x.sets) || 3))),
      reps: Number.isFinite(Number(x.reps)) && Number(x.reps) > 0 ? Math.min(1000, Math.round(Number(x.reps))) : null,
      weight_kg: Number.isFinite(Number(x.weight_kg)) && Number(x.weight_kg) > 0 ? Math.min(1000, Number(x.weight_kg)) : null,
    }));
}
