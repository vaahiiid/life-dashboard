import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, londonLocalToIso, londonToday } from "./dates";
import { isoWeekday, streak } from "./habits";

export type Area = { key: string; label: string; color: string; value: number; detail: string; href: string };
export type Nudge = { text: string; action: string; href: string; tone: "warn" | "info" | "good" };

const pct = (done: number, total: number) => (total ? Math.round((done / total) * 100) : 0);

/**
 * Everything the Today page needs to motivate (streaks, wins), show performance (scores)
 * and be proactive (what's next, what is about to slip). Uses the signed-in user's client (RLS).
 */
export async function loadInsights(supabase: SupabaseClient, now = new Date()) {
  const today = londonToday(now);
  const yesterday = addDays(today, -1);
  const monday = addDays(today, 1 - isoWeekday(today));
  const sunday = addDays(monday, 6);
  const monthStart = `${today.slice(0, 7)}-01`;
  const dayStart = londonLocalToIso(`${today}T00:00`)!;
  const yStart = londonLocalToIso(`${yesterday}T00:00`)!;
  const tomorrowStart = londonLocalToIso(`${addDays(today, 1)}T00:00`)!;
  const in48h = new Date(now.getTime() + 48 * 3600_000).toISOString();

  const [profile, tasksOpen, tasksDoneWeek, tasksDoneYesterday, workoutsWeek, habits, checks, jobs, bills, learning, meetings, inbox] = await Promise.all([
    supabase.from("profiles").select("display_name").maybeSingle(),
    supabase.from("tasks").select("id,title,area,due_date,priority").neq("status", "done").order("priority").order("due_date"),
    supabase.from("tasks").select("id,done_at").eq("status", "done").gte("done_at", londonLocalToIso(`${monday}T00:00`)!),
    supabase.from("tasks").select("id").eq("status", "done").gte("done_at", yStart).lt("done_at", dayStart),
    supabase.from("workouts").select("id,day,kind,notes,done,duration_min").gte("day", monday).lte("day", sunday),
    supabase.from("habits").select("id,title,link,weekdays,times_per_week,emoji").eq("archived", false).order("sort").order("created_at"),
    supabase.from("habit_checks").select("habit_id,day").eq("status", "done").gte("day", addDays(today, -400)),
    supabase.from("job_applications").select("id,company,role,stage,next_step,next_step_at").in("stage", ["applied", "interview", "offer"]),
    supabase.from("money_items").select("id,name,amount_gbp,due_date,paid").eq("kind", "bill").eq("skipped", false).gte("due_date", addDays(monthStart, -60)).lte("due_date", addDays(today, 7)),
    supabase.from("learning_items").select("id,title,progress_pct,next_session").eq("done", false),
    supabase.from("meetings").select("id,title,starts_at,ends_at,join_link").eq("all_day", false).gte("starts_at", dayStart).lt("starts_at", tomorrowStart).order("starts_at"),
    supabase.from("inbox_items").select("id", { count: "exact", head: true }).eq("status", "new"),
  ]);

  const name = profile.data?.display_name?.trim() || null;

  // Meetings today (deduplicated across calendars)
  const seen = new Set<string>();
  const todaysMeetings = (meetings.data ?? []).filter((m) => {
    const k = `${m.title}|${m.starts_at}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const nextMeeting = todaysMeetings.find((m) => new Date(m.ends_at ?? m.starts_at).getTime() > now.getTime()) ?? null;

  // Tasks
  const open = tasksOpen.data ?? [];
  const dueToday = open.filter((t) => t.due_date && t.due_date <= today);
  const overdue = open.filter((t) => t.due_date && t.due_date < today);
  const dueThisWeekOpen = open.filter((t) => t.due_date && t.due_date <= sunday).length;
  const doneThisWeek = (tasksDoneWeek.data ?? []).length;

  // Workouts
  const w = workoutsWeek.data ?? [];
  const workoutsToday = w.filter((x) => x.day === today);
  const plannedSoFar = w.filter((x) => x.day <= today);

  // Habits
  const byHabit = new Map<string, Set<string>>();
  for (const c of checks.data ?? []) {
    const s = byHabit.get(c.habit_id) ?? new Set<string>();
    s.add(c.day);
    byHabit.set(c.habit_id, s);
  }
  const hs = habits.data ?? [];
  const habitWeekCount = (id: string) => [...(byHabit.get(id) ?? [])].filter((d) => d >= monday && d <= sunday).length;
  const habitsToday = hs
    .filter((h) => (h.times_per_week ? byHabit.get(h.id)?.has(today) || habitWeekCount(h.id) < h.times_per_week : h.weekdays.includes(isoWeekday(today))))
    .map((h) => ({ ...h, done: byHabit.get(h.id)?.has(today) ?? false, streak: streak(h.weekdays, byHabit.get(h.id) ?? new Set(), today) }));
  let habitDue = 0;
  let habitHit = 0;
  for (let d = monday; d <= today; d = addDays(d, 1)) {
    for (const h of hs) {
      if (h.times_per_week ? !byHabit.get(h.id)?.has(d) : !h.weekdays.includes(isoWeekday(d))) continue;
      habitDue++;
      if (byHabit.get(h.id)?.has(d)) habitHit++;
    }
  }
  const bestStreak = habitsToday.reduce((a, h) => Math.max(a, h.streak), 0);

  // Jobs
  const js = jobs.data ?? [];
  const jobsWithStep = js.filter((j) => j.next_step_at && j.next_step_at >= now.toISOString());
  const jobSoon = js.filter((j) => j.next_step_at && j.next_step_at >= now.toISOString() && j.next_step_at <= in48h);

  // Money
  const b = bills.data ?? [];
  const billsMonth = b.filter((x) => x.due_date! >= monthStart && x.due_date! <= today);
  const billsDueSoon = b.filter((x) => !x.paid && x.due_date! <= addDays(today, 3));

  // Learning
  const l = learning.data ?? [];

  const areas: Area[] = [
    { key: "work", label: "Tasks", color: "var(--c-work)", value: pct(doneThisWeek, doneThisWeek + dueThisWeekOpen), detail: `${doneThisWeek} done, ${dueThisWeekOpen} open this week`, href: "/tasks" },
    { key: "health", label: "Gym", color: "var(--c-health)", value: pct(plannedSoFar.filter((x) => x.done).length, plannedSoFar.length), detail: `${w.filter((x) => x.done).length} of ${w.length} sessions`, href: "/workouts" },
    { key: "habits", label: "Habits", color: "var(--c-habits)", value: pct(habitHit, habitDue), detail: `${habitHit} of ${habitDue} ticks so far`, href: "/habits" },
    { key: "jobs", label: "Job search", color: "var(--c-jobs)", value: pct(jobsWithStep.length, js.length), detail: js.length ? `${jobsWithStep.length} of ${js.length} have a next step` : "No applications yet", href: "/jobs" },
    { key: "money", label: "Bills", color: "var(--c-money)", value: billsMonth.length ? pct(billsMonth.filter((x) => x.paid).length, billsMonth.length) : 100, detail: billsMonth.length ? `${billsMonth.filter((x) => x.paid).length} of ${billsMonth.length} paid` : "Nothing due yet", href: "/money" },
    { key: "learning", label: "Learning", color: "var(--c-learning)", value: l.length ? Math.round(l.reduce((a, x) => a + x.progress_pct, 0) / l.length) : 0, detail: l.length ? `${l.length} in progress` : "Nothing yet", href: "/learning" },
  ];

  // Day score: today's planned items that are done.
  const doneToday = (tasksDoneWeek.data ?? []).filter((t) => t.done_at && t.done_at >= dayStart).length;
  const todayItems = dueToday.length + doneToday + habitsToday.length + workoutsToday.length;
  const todayDone = doneToday + habitsToday.filter((h) => h.done).length + workoutsToday.filter((x) => x.done).length;
  const dayScore = pct(todayDone, todayItems);

  // Yesterday's win
  const yTasks = (tasksDoneYesterday.data ?? []).length;
  const yWorkout = w.some((x) => x.day === yesterday && x.done);
  const yHabits = hs.filter((h) => byHabit.get(h.id)?.has(yesterday)).length;
  const winParts = [yTasks && `${yTasks} task${yTasks > 1 ? "s" : ""} done`, yWorkout && "trained", yHabits && `${yHabits} habit${yHabits > 1 ? "s" : ""} ticked`].filter(Boolean) as string[];
  const win = winParts.length ? `Yesterday: ${winParts.join(", ")}. Keep it going.` : "New day, clean page. One small win gets the ball rolling.";

  // Heads up: things that are about to slip, each with one action.
  const nudges: Nudge[] = [];
  if (inbox.count) nudges.push({ text: `${inbox.count} new email${inbox.count > 1 ? "s" : ""} to act on (bills, jobs)`, action: "Open", href: "/inbox", tone: "info" });
  if (overdue.length) nudges.push({ text: `${overdue.length} overdue task${overdue.length > 1 ? "s" : ""}`, action: "Review", href: "/tasks", tone: "warn" });
  for (const bill of billsDueSoon.slice(0, 2)) nudges.push({ text: `${bill.name} £${Number(bill.amount_gbp).toFixed(0)} due ${bill.due_date! < today ? "(overdue)" : bill.due_date === today ? "today" : "soon"}`, action: "Pay", href: `/money?pay=${bill.id}`, tone: "warn" });
  for (const j of jobSoon.slice(0, 2)) nudges.push({ text: `${j.company}: ${j.next_step || "next step"} within 48h`, action: "Prepare", href: `/jobs/${j.id}`, tone: "info" });
  const atRisk = habitsToday.filter((h) => !h.done && h.streak >= 2);
  for (const h of atRisk.slice(0, 2)) nudges.push({ text: `${h.title}: keep your ${h.streak}-day streak`, action: h.link ? "Open app" : "Tick", href: h.link ?? "/habits", tone: "good" });
  if (w.length === 0) nudges.push({ text: "No gym sessions planned this week", action: "Plan", href: "/workouts", tone: "info" });
  if (l.length && !l.some((x) => x.next_session && x.next_session >= today)) nudges.push({ text: "No learning session planned", action: "Plan one", href: "/learning", tone: "info" });

  return { today, name, nextMeeting, todaysMeetings, dueToday, overdue, workoutsToday, habitsToday, bestStreak, areas, dayScore, todayItems, todayDone, win, nudges, learningToday: l.filter((x) => x.next_session === today) };
}
