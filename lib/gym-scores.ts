// Gym v3 helpers: scores per movement, the weekly plan text and reading a pasted plan.
// Plain module (no "use client"), so server pages and client components can both use it.
import type { Exercise } from "./gym";

export const SCORE_KINDS = [
  { id: "weight", label: "Weight", unit: "kg", emoji: "🏋️" },
  { id: "reps", label: "Reps", unit: "reps", emoji: "🔁" },
  { id: "time", label: "Time", unit: "min:sec", emoji: "⏱️" },
  { id: "distance", label: "Distance", unit: "m", emoji: "📏" },
  { id: "calories", label: "Calories", unit: "cal", emoji: "🔥" },
  { id: "rounds", label: "Rounds", unit: "rounds", emoji: "🔄" },
] as const;
export type ScoreKind = (typeof SCORE_KINDS)[number]["id"];
export const SCORE_KIND: Record<string, (typeof SCORE_KINDS)[number]> = Object.fromEntries(SCORE_KINDS.map((k) => [k.id, k]));

export type Score = {
  id: string; exercise_id: string; day: string; kind: ScoreKind; value: number;
  reps: number | null; sets: number | null; note: string | null; created_at: string;
};
export const SCORE_COLS = "id,exercise_id,day,kind,value,reps,sets,note,created_at";

export type PlanDay = { id: string; weekday: number; kind: string; notes: string | null };
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** 1 = Monday … 7 = Sunday for an ISO date. */
export function weekdayOf(isoDate: string) {
  const d = new Date(`${isoDate}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

/** The score type a movement usually uses. */
export function defaultKind(e: Pick<Exercise, "measure"> | undefined): ScoreKind {
  if (!e) return "weight";
  return e.measure === "weight_reps" ? "weight" : e.measure === "reps" ? "reps" : e.measure === "time" ? "time" : "distance";
}

/** Time: faster is better, except holds such as a plank, where longer is better. */
export function timeLongerIsBetter(name: string) {
  return /plank|hold|hang|l-sit|wall sit|hollow/i.test(name);
}

/** A number for comparing two scores of the same kind (bigger = better). */
export function rank(s: Pick<Score, "kind" | "value" | "reps">, name: string) {
  const v = Number(s.value);
  if (s.kind === "time") return timeLongerIsBetter(name) ? v : -v;
  if (s.kind === "rounds") return v * 10000 + Number(s.reps ?? 0);
  if (s.kind === "weight") return v * 10000 + Number(s.reps ?? 0); // heavier first, then more reps
  return v;
}

export function fmtTime(sec: number) {
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
}

const num = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100));

/** "80 kg × 5", "3:45", "400 m", "12 + 5 rounds" … */
export function fmtScore(s: Pick<Score, "kind" | "value" | "reps" | "sets">) {
  const v = Number(s.value);
  switch (s.kind) {
    case "weight":
      return `${num(v)} kg${s.reps ? ` × ${s.reps}` : ""}${s.sets && s.sets > 1 ? ` · ${s.sets} sets` : ""}`;
    case "reps":
      return `${num(v)} reps${s.sets && s.sets > 1 ? ` · ${s.sets} sets` : ""}`;
    case "time":
      return fmtTime(v);
    case "distance":
      return v >= 1000 ? `${num(v / 1000)} km` : `${num(v)} m`;
    case "calories":
      return `${num(v)} cal`;
    case "rounds":
      return `${num(v)}${s.reps ? ` + ${s.reps}` : ""} rounds`;
  }
}

/** Short value for chart axes. */
export function fmtAxis(kind: ScoreKind, v: number) {
  if (kind === "time") return fmtTime(v);
  if (kind === "distance") return v >= 1000 ? `${num(v / 1000)}k` : num(v);
  return num(v);
}

export function planKind(text: string): "gym" | "crossfit" | "other" | "rest" {
  const t = text.toLowerCase();
  if (/^\s*(rest|off|recovery)\b/.test(t) || t.trim() === "") return "rest";
  if (/\b(wod|amrap|emom|for time|crossfit|metcon|chipper|tabata)\b/.test(t)) return "crossfit";
  if (/\b(run|swim|bike|walk|yoga|stretch|mobility)\b/.test(t) && !/\b(squat|press|deadlift|row|curl)\b/.test(t)) return "other";
  return "gym";
}

const DAY_RE = /^\s*[-*•#]*\s*(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(?:day|nesday|sday|urday|rsday)?\b\.?\s*[:\-–—.)]?\s*(.*)$/i;
const DAY_INDEX: Record<string, number> = { mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6, sun: 7 };

/** Read a pasted week ("Monday: back squat 5x5 …") into one text per weekday. */
export function parseWeek(text: string): { weekday: number; notes: string }[] {
  const out = new Map<number, string[]>();
  let cur: number | null = null;
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const m = raw.match(DAY_RE);
    if (m) {
      cur = DAY_INDEX[m[1].toLowerCase()];
      if (!out.has(cur)) out.set(cur, []);
      if (m[2].trim()) out.get(cur)!.push(m[2].trim());
      continue;
    }
    if (cur != null && raw.trim()) out.get(cur)!.push(raw.trim());
  }
  return [...out.entries()].sort((a, b) => a[0] - b[0]).map(([weekday, lines]) => ({ weekday, notes: lines.join("\n").slice(0, 2000) }));
}

/** Movements from the user's library that a plan text mentions, in the order they appear. */
export function movementsIn(text: string | null, exercises: Exercise[]) {
  if (!text) return [];
  const t = text.toLowerCase();
  const found: { e: Exercise; at: number; key: string }[] = [];
  for (const e of exercises) {
    if (e.archived) continue;
    const name = e.name.toLowerCase().replace(/\s*\(.*\)\s*/, "").trim();
    if (name.length < 3) continue;
    const re = new RegExp(`(^|[^a-z])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/-/g, "[- ]?")}(e?s)?(?![a-z])`, "i");
    const m = re.exec(t);
    if (m) found.push({ e, at: m.index, key: name });
  }
  // Drop a shorter name inside a longer one found at the same place (e.g. "Squat" inside "Back squat").
  return found
    .sort((a, b) => a.at - b.at || b.e.name.length - a.e.name.length)
    .filter((f, i, arr) => !arr.some((g, j) => j !== i && g.key.length > f.key.length && g.key.includes(f.key)))
    .map((f) => f.e);
}
