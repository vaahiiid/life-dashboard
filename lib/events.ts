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

// ---------- Birthdays v2 ----------

export type Gift = { text: string; done: boolean };
export type Person = EventRow & {
  relation: string | null; emoji: string | null; color: string | null; phone: string | null; gifts: Gift[]; wished_years: number[]; message: string | null;
};
export const PERSON_COLS = "id,title,kind,month,day,year,repeats,remind_days,notes,relation,emoji,color,phone,gifts,wished_years,message";

export const RELATIONS = [
  { id: "family", label: "Family", emoji: "🏠", color: "#ee46bc" },
  { id: "friend", label: "Friends", emoji: "🤝", color: "#465fff" },
  { id: "work", label: "Work", emoji: "💼", color: "#f79009" },
  { id: "other", label: "Other", emoji: "✨", color: "#12b76a" },
] as const;
export const RELATION: Record<string, (typeof RELATIONS)[number]> = Object.fromEntries(RELATIONS.map((r) => [r.id, r]));
export const KINDS_V2 = [
  { id: "birthday", label: "Birthday", emoji: "🎂" },
  { id: "anniversary", label: "Anniversary", emoji: "💍" },
  { id: "other", label: "Other date", emoji: "📅" },
] as const;
const PALETTE = ["#ee46bc", "#7a5af8", "#465fff", "#0ba5ec", "#12b76a", "#f79009", "#f04438", "#15b79e"];

/** A steady colour per person (their own choice wins). */
export function personColour(p: Pick<Person, "color" | "title">) {
  if (p.color) return p.color;
  let h = 0;
  for (const ch of p.title) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/** "Sara's birthday" -> "SA"; "Ali Reza" -> "AR". */
export function initials(title: string) {
  const clean = title.replace(/['’]s\b.*$/i, "").replace(/\b(birthday|anniversary)\b/gi, "").trim() || title;
  const parts = clean.replace(/\(.*?\)/g, "").split(/\s+/).map((w) => w.replace(/[^\p{L}]/gu, "")).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? parts[0]?.[1] ?? "")).toUpperCase();
}

export function zodiac(month: number, day: number) {
  const z: [number, number, string, string][] = [
    [1, 20, "Capricorn", "♑"], [2, 19, "Aquarius", "♒"], [3, 21, "Pisces", "♓"], [4, 20, "Aries", "♈"], [5, 21, "Taurus", "♉"], [6, 21, "Gemini", "♊"],
    [7, 23, "Cancer", "♋"], [8, 23, "Leo", "♌"], [9, 23, "Virgo", "♍"], [10, 23, "Libra", "♎"], [11, 22, "Scorpio", "♏"], [12, 22, "Sagittarius", "♐"],
  ];
  const [, , name, sign] = z.find(([m, d]) => month === m && day < d) ?? z.find(([m]) => m === (month % 12) + 1) ?? z[0];
  return { name, sign };
}

export function defaultMessage(p: Pick<Person, "title" | "kind">, years: number | null) {
  const name = p.title.replace(/['’]s\b.*$/i, "").trim();
  if (p.kind === "anniversary") return `Happy anniversary, ${name}! 🥂 Wishing you many more happy years together.`;
  if (p.kind === "birthday") return `Happy birthday, ${name}! 🎉${years ? ` ${years} looks great on you.` : ""} Wishing you a wonderful year ahead.`;
  return `Thinking of you today, ${name}! ✨`;
}

export function normaliseGifts(v: unknown): Gift[] {
  return Array.isArray(v) ? v.filter((g) => g && typeof g.text === "string").map((g) => ({ text: String(g.text).slice(0, 100), done: !!g.done })).slice(0, 30) : [];
}
