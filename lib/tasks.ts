import * as chrono from "chrono-node";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, TZ } from "@/lib/dates";

export type Category = { id: string; name: string; emoji: string; color: string; area: string; sort: number; archived: boolean };
export type Task = {
  id: string;
  title: string;
  notes: string | null;
  priority: number; // 1 high, 2 normal, 3 low
  due_date: string | null;
  remind_at: string | null;
  status: string;
  done_at: string | null;
  someday: boolean;
  category_id: string | null;
  goal_id: string | null;
  created_at: string;
};

/** Colours to pick from (bright enough on white and dark). */
export const CATEGORY_COLOURS = ["#465fff", "#7a5af8", "#ee46bc", "#f04438", "#f79009", "#eab308", "#12b76a", "#0ba5ec", "#06aed4", "#667085"];

/** A first set the user can rename, recolour or remove. */
export const STARTER_CATEGORIES = [
  { name: "Work", emoji: "💼", color: "#465fff", area: "work" },
  { name: "Family", emoji: "👨‍👩‍👧", color: "#ee46bc", area: "personal" },
  { name: "Personal", emoji: "🙂", color: "#7a5af8", area: "personal" },
  { name: "Health", emoji: "💪", color: "#12b76a", area: "health" },
  { name: "Money", emoji: "💷", color: "#f79009", area: "money" },
  { name: "Job search", emoji: "🎯", color: "#0ba5ec", area: "job_search" },
  { name: "Learning", emoji: "📚", color: "#eab308", area: "learning" },
];

const TASK_COLS = "id,title,notes,priority,due_date,remind_at,status,done_at,someday,category_id,goal_id,created_at";

/** Categories, creating the starter set on first visit and filing existing tasks by their old area. */
export async function loadCategories(db: SupabaseClient): Promise<Category[]> {
  const { data } = await db.from("task_categories").select("id,name,emoji,color,area,sort,archived").order("sort").order("created_at");
  if (data && data.length) return data as Category[];
  const { data: made } = await db
    .from("task_categories")
    .insert(STARTER_CATEGORIES.map((c, i) => ({ ...c, sort: i })))
    .select("id,name,emoji,color,area,sort,archived");
  const list = (made ?? []) as Category[];
  // Old tasks only had an area: put each in the first category with that area.
  for (const c of list) {
    if (c.name === "Family") continue;
    await db.from("tasks").update({ category_id: c.id }).eq("area", c.area).is("category_id", null);
  }
  return list;
}

/** Open tasks plus everything finished in the last 30 days. */
export async function loadTasks(db: SupabaseClient, today: string): Promise<Task[]> {
  const since = `${addDays(today, -30)}T00:00:00Z`;
  const [open, done] = await Promise.all([
    db.from("tasks").select(TASK_COLS).neq("status", "done").order("due_date", { ascending: true, nullsFirst: false }).order("priority").order("created_at"),
    db.from("tasks").select(TASK_COLS).eq("status", "done").gte("done_at", since).order("done_at", { ascending: false }).limit(300),
  ]);
  return [...((open.data ?? []) as Task[]), ...((done.data ?? []) as Task[])];
}

export type Parsed = { title: string; due: string | null; someday: boolean; priority: number; categoryId: string | null; dateText: string | null };

const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);

/**
 * Read a one-line task like "Call mum tomorrow #family !1".
 * Dates: today, tomorrow, fri, next week, 3 Jan, in 2 days … (UK day/month order).
 * #name picks a category, !1 / !high marks it important, "someday" parks it.
 */
export function parseQuickAdd(text: string, categories: Category[], now = new Date()): Parsed {
  let t = ` ${text} `;
  let priority = 2;
  let categoryId: string | null = null;
  let someday = false;

  const pri = t.match(/\s(!{1,3}|!(?:1|2|3|high|low)|p[123])(?=\s)/i);
  if (pri) {
    const v = pri[1].toLowerCase();
    priority = v === "!3" || v === "p3" || v === "!low" ? 3 : v === "!2" || v === "p2" ? 2 : 1;
    t = t.replace(pri[0], " ");
  }
  const tag = t.match(/\s#([\p{L}\p{N}_-]+)/u);
  if (tag) {
    const want = tag[1].toLowerCase().replace(/[-_]/g, " ");
    const hit = categories.find((c) => c.name.toLowerCase() === want) ?? categories.find((c) => c.name.toLowerCase().startsWith(want));
    if (hit) {
      categoryId = hit.id;
      t = t.replace(tag[0], " ");
    }
  }
  if (/\ssomeday\s/i.test(t)) {
    someday = true;
    t = t.replace(/\ssomeday(?=\s)/i, " ");
  }
  let due: string | null = null;
  let dateText: string | null = null;
  if (!someday) {
    const ref = { instant: now, timezone: "Europe/London" };
    const found = chrono.en.GB.parse(t, ref, { forwardDate: true })[0];
    if (found) {
      due = ymd(found.start.date());
      dateText = found.text;
      t = t.slice(0, found.index) + " " + t.slice(found.index + found.text.length);
      // "by", "on", "due" left hanging before the date
      t = t.replace(/\s(by|on|due|at)\s*$/i, " ");
    }
  }
  return { title: t.replace(/\s+/g, " ").trim(), due, someday, priority, categoryId, dateText };
}

/** "Today", "Tomorrow", "Fri 19 Dec" … */
export function dueLabel(due: string, today: string) {
  if (due === today) return "Today";
  if (due === addDays(today, 1)) return "Tomorrow";
  if (due === addDays(today, -1)) return "Yesterday";
  const d = new Date(`${due}T12:00:00Z`);
  const diff = (d.getTime() - new Date(`${today}T12:00:00Z`).getTime()) / 86400000;
  const opts: Intl.DateTimeFormatOptions = diff > 0 && diff < 7 ? { weekday: "long" } : { weekday: "short", day: "numeric", month: "short" };
  return new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: "UTC" }).format(d);
}
