import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, addMonths, londonLocalToIso, londonToday } from "./dates";
import { all } from "./stats";
import { nextOccurrence, type EventRow } from "./events";
import { FIXED_COLS, monthOf, virtualBills, type FixedBill } from "./bills";

/** Everything with a date, in one shape, for the calendar page. */
export type CalKind = "meeting" | "allday" | "birthday" | "task" | "bill" | "gym" | "job" | "learning";
export type CalItem = {
  id: string; kind: CalKind; title: string; day: string; // London date
  start: string | null; end: string | null; // ISO for timed items
  href: string; done?: boolean; meta?: string | null; join?: string | null; location?: string | null; emoji?: string;
};

export const SOURCES: { id: CalKind; label: string; color: string; emoji: string }[] = [
  { id: "meeting", label: "Meetings", color: "#465fff", emoji: "📅" },
  { id: "allday", label: "All-day", color: "#0ba5ec", emoji: "🗓️" },
  { id: "birthday", label: "Birthdays", color: "#ee46bc", emoji: "🎂" },
  { id: "task", label: "Tasks", color: "#7a5af8", emoji: "✅" },
  { id: "bill", label: "Bills", color: "#f04438", emoji: "💷" },
  { id: "gym", label: "Gym", color: "#12b76a", emoji: "🏋️" },
  { id: "job", label: "Job steps", color: "#f79009", emoji: "💼" },
  { id: "learning", label: "Learning", color: "#15b79e", emoji: "📚" },
];
export const SOURCE: Record<string, (typeof SOURCES)[number]> = Object.fromEntries(SOURCES.map((s) => [s.id, s]));

const GYM: Record<string, string> = { gym: "Gym", crossfit: "CrossFit", other: "Workout" };

/** Load every dated item between two London dates (inclusive). */
export async function loadAgenda(db: SupabaseClient, from: string, to: string): Promise<CalItem[]> {
  const fromIso = londonLocalToIso(`${from}T00:00`)!;
  const toIso = londonLocalToIso(`${addDays(to, 1)}T00:00`)!;
  const [meetings, events, tasks, bills, gym, jobs, learning, fixed] = await Promise.all([
    all<{ id: string; title: string; starts_at: string; ends_at: string | null; join_link: string | null; location: string | null; all_day: boolean }>((a, b) =>
      // all-day items are stored at midday UTC; look back a month so long trips that started earlier still show
      db.from("meetings").select("id,title,starts_at,ends_at,join_link,location,all_day").gte("starts_at", new Date(Date.parse(fromIso) - 31 * 86_400_000).toISOString()).lt("starts_at", toIso).order("starts_at").range(a, b),
    ),
    db.from("events").select("id,title,kind,month,day,year,repeats,remind_days,notes,emoji"),
    db.from("tasks").select("id,title,due_date,status,priority").gte("due_date", from).lte("due_date", to).limit(2000),
    db.from("money_items").select("id,name,amount_gbp,due_date,paid,kind,fixed_bill_id,bill_month").eq("kind", "bill").eq("skipped", false).gte("due_date", from).lte("due_date", to).limit(2000),
    db.from("workouts").select("id,day,kind,notes,done,duration_min,started_at").gte("day", from).lte("day", to).limit(2000),
    db.from("job_applications").select("id,company,role,next_step,next_step_at").gte("next_step_at", fromIso).lt("next_step_at", toIso).limit(500),
    db.from("learning_items").select("id,title,next_session").gte("next_session", from).lte("next_session", to).limit(500),
    db.from("fixed_bills").select(FIXED_COLS),
  ]);

  const items: CalItem[] = [];
  for (const m of meetings) {
    if (m.all_day) {
      const s = m.starts_at.slice(0, 10);
      const e = m.ends_at ? m.ends_at.slice(0, 10) : s;
      const last = e > s ? addDays(e, -1) : s; // end date is exclusive in calendars
      for (let d = s; d <= last && d <= to; d = addDays(d, 1)) {
        if (d < from) continue;
        items.push({ id: `${m.id}:${d}`, kind: "allday", title: m.title, day: d, start: null, end: null, href: "", location: m.location, meta: last > s ? `Day ${Math.round((Date.parse(d) - Date.parse(s)) / 86_400_000) + 1} of ${Math.round((Date.parse(last) - Date.parse(s)) / 86_400_000) + 1}` : null });
      }
      continue;
    }
    if (m.starts_at < fromIso) continue;
    items.push({ id: m.id, kind: "meeting", title: m.title, day: londonToday(new Date(m.starts_at)), start: m.starts_at, end: m.ends_at, href: "", join: m.join_link, location: m.location });
  }
  // Birthdays: every occurrence in the range (the range can cross a new year)
  for (const e of (events.data ?? []) as (EventRow & { emoji: string | null })[]) {
    for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) {
      const u = nextOccurrence(e, `${y}-01-01`);
      if (!u || u.date < from || u.date > to || !u.date.startsWith(String(y))) continue;
      const years = u.years ? (e.kind === "birthday" ? `turns ${u.years}` : `${u.years} years`) : null;
      items.push({ id: `${e.id}:${y}`, kind: "birthday", title: e.title, day: u.date, start: null, end: null, href: `/events?open=${e.id}`, meta: years, emoji: e.emoji || (e.kind === "anniversary" ? "💍" : e.kind === "other" ? "📅" : "🎂") });
    }
  }
  for (const t of tasks.data ?? []) items.push({ id: t.id, kind: "task", title: t.title, day: t.due_date, start: null, end: null, href: `/tasks?open=${t.id}`, done: t.status === "done", meta: t.priority === 1 ? "High priority" : null });
  const fixedList = (fixed.data ?? []) as FixedBill[];
  const emoji = new Map(fixedList.map((f) => [f.id, f.emoji]));
  for (const b of bills.data ?? []) items.push({ id: b.id, kind: "bill", title: b.name, day: b.due_date, start: null, end: null, href: `/money?pay=${b.id}`, done: b.paid, meta: `£${Number(b.amount_gbp).toFixed(2)}`, emoji: (b.fixed_bill_id && emoji.get(b.fixed_bill_id)) || undefined });
  // Fixed monthly bills in months that have not started yet (nothing stored for them so far).
  const storedByMonth = new Map<string, { fixed_bill_id: string | null }[]>();
  for (const b of bills.data ?? []) if (b.bill_month) storedByMonth.set(b.bill_month, [...(storedByMonth.get(b.bill_month) ?? []), b]);
  for (let mo = monthOf(from); mo <= to; mo = addMonths(mo, 1)) {
    for (const v of virtualBills(fixedList, mo, storedByMonth.get(mo) ?? [])) {
      if (v.due_date! < from || v.due_date! > to || v.due_date! < londonToday()) continue;
      items.push({ id: v.key, kind: "bill", title: v.name, day: v.due_date!, start: null, end: null, href: `/money?month=${mo.slice(0, 7)}`, done: false, meta: `£${v.amount_gbp.toFixed(2)} · every month`, emoji: v.emoji || undefined });
    }
  }
  for (const w of gym.data ?? []) items.push({ id: w.id, kind: "gym", title: w.notes || GYM[w.kind] || "Workout", day: w.day, start: null, end: null, href: `/workouts?d=${w.day}`, done: w.done, meta: [GYM[w.kind], w.duration_min ? `${w.duration_min} min` : null].filter(Boolean).join(" · ") });
  for (const j of jobs.data ?? []) items.push({ id: j.id, kind: "job", title: `${j.company}${j.next_step ? `: ${j.next_step}` : ""}`, day: londonToday(new Date(j.next_step_at)), start: j.next_step_at, end: null, href: `/jobs/${j.id}`, meta: j.role });
  for (const l of learning.data ?? []) items.push({ id: l.id, kind: "learning", title: l.title, day: l.next_session, start: null, end: null, href: `/learning/${l.id}`, meta: "Study session" });
  return items;
}
