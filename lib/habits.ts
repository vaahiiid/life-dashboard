import { addDays, londonToday } from "./dates";

/** 1 = Monday ... 7 = Sunday for a YYYY-MM-DD date. */
export function isoWeekday(isoDate: string): number {
  const d = new Date(`${isoDate}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

export const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Consecutive scheduled days ticked, counting back from today (today is allowed to be not yet done). */
export function streak(weekdays: number[], checked: Set<string>, today: string): number {
  let n = 0;
  let day = today;
  if (!checked.has(day)) day = addDays(day, -1);
  for (let i = 0; i < 400; i++) {
    if (weekdays.includes(isoWeekday(day))) {
      if (!checked.has(day)) break;
      n++;
    }
    day = addDays(day, -1);
  }
  return n;
}

export function daysLabel(weekdays: number[]): string {
  if (weekdays.length === 7) return "Every day";
  if (weekdays.join() === "1,2,3,4,5") return "Weekdays";
  if (weekdays.join() === "6,7") return "Weekends";
  return weekdays.map((d) => WEEKDAY_SHORT[d - 1]).join(", ");
}

// ---------- Habits v2 ----------

export type TimeOfDay = "morning" | "afternoon" | "evening" | "anytime";
export type Habit = {
  id: string; title: string; emoji: string | null; color: string | null; link: string | null; weekdays: number[]; minutes: number | null;
  notes: string | null; archived: boolean; target: number; unit: string | null; times_per_week: number | null; time_of_day: TimeOfDay;
  identity: string | null; sort: number; created_at: string;
};
export const HABIT_COLS = "id,title,emoji,color,link,weekdays,minutes,notes,archived,target,unit,times_per_week,time_of_day,identity,sort,created_at";
export type Check = { status: "done" | "partial" | "skip"; count: number | null; note: string | null };
/** habit id -> day -> check */
export type CheckMap = Record<string, Record<string, Check>>;

export const HABIT_COLOURS = ["#465fff", "#12b76a", "#f04438", "#f79009", "#7a5af8", "#ee46bc", "#0ba5ec", "#eab308", "#15b79e", "#667085"];
export const HABIT_EMOJIS = ["🧠", "📚", "🧘", "🏃", "🚶", "💪", "🤸", "🚴", "🏊", "💧", "🥗", "🍎", "🚭", "🍷", "☕", "😴", "🛏️", "🌅", "📝", "✍️", "🙏", "💊", "🦷", "🧴", "🎯", "💼", "💻", "📞", "💰", "🧹", "🌱", "🎸", "🎨", "🗣️", "🇬🇧", "📵", "❤️", "👨‍👩‍👧", "⭐", "✅"];
export const TIMES: { id: TimeOfDay; label: string; emoji: string }[] = [
  { id: "morning", label: "Morning", emoji: "🌅" },
  { id: "afternoon", label: "Afternoon", emoji: "☀️" },
  { id: "evening", label: "Evening", emoji: "🌙" },
  { id: "anytime", label: "Any time", emoji: "⏳" },
];

/** Ideas to start from. Tapping one only fills the form; nothing is saved until the user presses Save. */
export const HABIT_IDEAS: { title: string; emoji: string; color: string; target?: number; unit?: string; time: TimeOfDay; perWeek?: number }[] = [
  { title: "Brain training", emoji: "🧠", color: "#7a5af8", target: 15, unit: "min", time: "morning" },
  { title: "Read", emoji: "📚", color: "#465fff", target: 20, unit: "pages", time: "evening" },
  { title: "Meditate", emoji: "🧘", color: "#15b79e", target: 10, unit: "min", time: "morning" },
  { title: "Walk", emoji: "🚶", color: "#12b76a", target: 8000, unit: "steps", time: "anytime" },
  { title: "Stretch", emoji: "🤸", color: "#f79009", time: "morning" },
  { title: "Journal", emoji: "📝", color: "#ee46bc", time: "evening" },
  { title: "English practice", emoji: "🇬🇧", color: "#0ba5ec", target: 20, unit: "min", time: "anytime" },
  { title: "No phone in bed", emoji: "📵", color: "#f04438", time: "evening" },
  { title: "Vitamins", emoji: "💊", color: "#eab308", time: "morning" },
  { title: "Call family", emoji: "👨‍👩‍👧", color: "#ee46bc", time: "evening", perWeek: 2 },
  { title: "Sleep by 22:30", emoji: "😴", color: "#667085", time: "evening" },
  { title: "Plan tomorrow", emoji: "🎯", color: "#465fff", time: "evening" },
];

export const habitColour = (h: Pick<Habit, "color">) => h.color || "#465fff";
export const isWeekly = (h: Pick<Habit, "times_per_week">) => !!h.times_per_week;
export const isDone = (c?: Check) => c?.status === "done";
export const mondayOfDay = (d: string) => addDays(d, 1 - isoWeekday(d));

/** Scheduled on this day? Weekly ("3 times a week") habits can be done any day. */
export function scheduledOn(h: Pick<Habit, "weekdays" | "times_per_week">, day: string) {
  return isWeekly(h) || h.weekdays.includes(isoWeekday(day));
}

export function weekDone(days: Record<string, Check> | undefined, day: string) {
  const mon = mondayOfDay(day);
  let n = 0;
  for (let i = 0; i < 7; i++) if (isDone(days?.[addDays(mon, i)])) n++;
  return n;
}

/** Due today = shown in today's list: scheduled day, or weekly habit whose week isn't met yet (or done today). */
export function dueOn(h: Habit, days: Record<string, Check> | undefined, day: string) {
  if (isWeekly(h)) return isDone(days?.[day]) || weekDone(days, day) < (h.times_per_week ?? 7);
  return h.weekdays.includes(isoWeekday(day));
}

/** Current and best streak. Skipped days never break a streak. Weekly habits count weeks that met the goal. */
export function streaks(h: Habit, days: Record<string, Check> | undefined, today: string): { current: number; best: number; unit: "day" | "week" } {
  const d = days ?? {};
  const start = londonToday(new Date(h.created_at));
  const first = Object.keys(d).sort()[0];
  const from = first && first < start ? first : start;
  if (isWeekly(h)) {
    const goal = h.times_per_week ?? 1;
    let best = 0, run = 0;
    for (let w = mondayOfDay(from); w <= today; w = addDays(w, 7)) {
      const n = weekDone(d, w);
      if (n >= goal) best = Math.max(best, ++run);
      else if (w !== mondayOfDay(today)) run = 0;
    }
    return { current: run, best, unit: "week" };
  }
  let best = 0, run = 0;
  for (let day = from; day <= today; day = addDays(day, 1)) {
    const c = d[day];
    if (isDone(c)) best = Math.max(best, ++run);
    else if (c?.status === "skip" || !h.weekdays.includes(isoWeekday(day))) continue;
    else if (day !== today) run = 0;
  }
  return { current: run, best, unit: "day" };
}

/**
 * Habit strength 0-100, like Loop Habit Tracker: a slowly moving average of scheduled days,
 * so one missed day lowers it a little instead of resetting everything to zero.
 */
export function strength(h: Habit, days: Record<string, Check> | undefined, today: string): number {
  const d = days ?? {};
  const start = londonToday(new Date(h.created_at));
  const first = Object.keys(d).sort()[0];
  const from = first && first < start ? first : start;
  const perWeek = isWeekly(h) ? (h.times_per_week ?? 7) : h.weekdays.length || 7;
  const k = Math.pow(0.5, perWeek / 7 / 13); // half-life about 13 scheduled-day equivalents
  let s = 0;
  for (let day = from; day <= today; day = addDays(day, 1)) {
    const c = d[day];
    if (c?.status === "skip") continue;
    if (isWeekly(h)) {
      // weekly: judge on Sundays (or today) by the share of the goal met
      if (isoWeekday(day) !== 7 && day !== today) continue;
      const v = Math.min(1, weekDone(d, day) / perWeek);
      const kw = Math.pow(0.5, 1 / 6);
      if (day === today && isoWeekday(day) !== 7 && v < 1) continue;
      s = s * kw + v * (1 - kw);
      continue;
    }
    if (!h.weekdays.includes(isoWeekday(day)) && !isDone(c)) continue;
    if (day === today && !isDone(c)) continue; // today isn't over yet
    const v = isDone(c) ? 1 : c?.status === "partial" && c.count ? Math.min(1, c.count / h.target) : 0;
    s = s * k + v * (1 - k);
  }
  return Math.round(s * 100);
}

export function progress(h: Habit, c?: Check) {
  if (isDone(c)) return 1;
  if (c?.status === "partial" && c.count) return Math.min(0.99, c.count / h.target);
  return 0;
}

export function goalLabel(h: Pick<Habit, "target" | "unit" | "times_per_week" | "weekdays">) {
  const g = h.target > 1 || h.unit ? `${fmtNum(h.target)}${h.unit ? ` ${h.unit}` : " times"}` : "";
  const when = h.times_per_week ? `${h.times_per_week}× a week` : daysLabel(h.weekdays);
  return [g, when].filter(Boolean).join(" · ");
}

export const fmtNum = (n: number) => (Number.isInteger(n) ? n.toLocaleString("en-GB") : String(Math.round(n * 10) / 10));

/** Counted one by one (e.g. 8 glasses): each tap adds 1. Otherwise one tap marks it done; exact amounts go in the habit's sheet. */
export const tapsCount = (h: Pick<Habit, "target" | "unit">) => h.target > 1 && h.target <= 20 && (!h.unit || ["times", "glasses", "reps"].includes(h.unit));
