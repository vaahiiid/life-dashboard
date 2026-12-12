import type { SupabaseClient } from "@supabase/supabase-js";

export type EventRow = { id: string; title: string; kind: string; month: number; day: number; year: number | null; repeats: string; remind_days: number; notes: string | null };
export type Upcoming = EventRow & { date: string; daysUntil: number; years: number | null };

export const KIND_EMOJI: Record<string, string> = { birthday: "🎂", anniversary: "💍", other: "📅" };
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function iso(y: number, m: number, d: number) {
  // 29 Feb falls on 28 Feb in other years; 31st falls on the last day of shorter months.
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${y}-${String(m).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
}

/** When this event next happens (today counts), or null if a one-off date has passed. */
export function nextOccurrence(e: EventRow, today: string): Upcoming | null {
  const y = Number(today.slice(0, 4));
  let date: string;
  if (e.repeats === "once") {
    if (!e.year) return null;
    date = iso(e.year, e.month, e.day);
    if (date < today) return null;
  } else {
    date = iso(y, e.month, e.day);
    if (date < today) date = iso(y + 1, e.month, e.day);
  }
  const years = e.repeats === "yearly" && e.year ? Number(date.slice(0, 4)) - e.year : null;
  return { ...e, date, daysUntil: daysBetween(today, date), years: years && years > 0 ? years : null };
}

export async function loadUpcoming(db: SupabaseClient, today: string, userId?: string) {
  let q = db.from("events").select("id,title,kind,month,day,year,repeats,remind_days,notes");
  if (userId) q = q.eq("user_id", userId);
  const { data } = await q;
  const all = (data ?? []) as EventRow[];
  const upcoming = all.map((e) => nextOccurrence(e, today)).filter(Boolean) as Upcoming[];
  upcoming.sort((a, b) => a.daysUntil - b.daysUntil || a.title.localeCompare(b.title));
  return { all, upcoming };
}

export function whenText(u: Upcoming) {
  return u.daysUntil === 0 ? "Today" : u.daysUntil === 1 ? "Tomorrow" : `In ${u.daysUntil} days`;
}

export function yearsText(u: Upcoming) {
  if (!u.years) return "";
  return u.kind === "birthday" ? `turns ${u.years}` : `${u.years} year${u.years === 1 ? "" : "s"}`;
}
