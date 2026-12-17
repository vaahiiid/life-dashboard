import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncCalendars } from "@/lib/calendar";
import { addDays, formatDay, formatTime, londonLocalToIso, londonToday, TZ } from "@/lib/dates";
import { APP_URL, esc, layout, section, sendEmail } from "@/lib/email";
import { isoWeekday } from "@/lib/habits";
import { KIND_EMOJI, loadUpcoming, whenText, yearsText, type Upcoming } from "@/lib/events";

function eventLine(u: Upcoming) {
  return `${KIND_EMOJI[u.kind]} <strong>${esc(whenText(u))}</strong>: ${esc(u.title)}${yearsText(u) ? ` (${esc(yearsText(u))})` : ""}${u.daysUntil ? `, ${esc(formatDay(u.date))}` : ""}${u.notes ? `<br><span style="color:#666">${esc(u.notes)}</span>` : ""}`;
}


const MIN = 60_000;
const MEETING_LEAD_MIN = 15; // email about 15 minutes before a meeting
const JOB_LEAD_MIN = 60; // and 60 minutes before an interview or other job step
export const DIGEST_WINDOW_HOURS = 3;
const BILL_MORNING_HOUR = 9; // bill reminders 2 days and 1 day before, from 9am
const BILL_NIGHT_HOUR = 21; // the night before, from 9pm
const BILL_ASK_HOUR = 18; // on the day: "was it paid?" from 6pm
 // morning email is only sent within 3 hours of the chosen time

export type Profile = { id: string; email: string | null; display_name: string | null; digest_hour: number; digest_enabled: boolean; reminders_enabled: boolean; recap_enabled: boolean; recap_hour: number };

export function londonHour(now: Date) {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(now));
}

/** Records that a reminder was sent. Returns false if it was already recorded (so nothing is sent twice). */
async function claim(db: SupabaseClient, userId: string, itemType: string, itemId: string, kind: string) {
  const { error } = await db.from("reminders_sent").insert({ user_id: userId, item_type: itemType, item_id: itemId, kind });
  return !error;
}

async function release(db: SupabaseClient, itemType: string, itemId: string, kind: string) {
  await db.from("reminders_sent").delete().match({ item_type: itemType, item_id: itemId, kind });
}

// A different opening line each day of the year.
const MORNING_LINES = [
  "Early start, clear head. Today is yours to shape.",
  "You are up before most of the country. Use that quiet hour well.",
  "One focused step at a time. Small wins add up to big ones.",
  "Discipline is choosing what you want most over what you want now. You've got this.",
  "New day, clean page. Decide what matters and do that first.",
  "Progress, not perfection. Show up and keep moving.",
  "The work you do this morning is a gift to the person you'll be tonight.",
  "Strong body, calm mind, clear plan. Let's go.",
  "You don't have to do everything today, only the right things.",
  "Every interview, every rep, every task is a step forward. Keep stacking them.",
  "Breathe, drink some water, look at your plan. Then go and win the morning.",
  "Consistency beats intensity. Today, just be consistent.",
];

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

function link(url: string | null, label: string) {
  return url ? ` · <a href="${esc(url)}">${esc(label)}</a>` : "";
}

export async function morningDigest(db: SupabaseClient, p: Profile, now: Date) {
  const kind = `digest-${londonToday(now)}`;
  if (!(await claim(db, p.id, "digest", p.id, kind))) return;
  const { subject, html } = await buildMorning(db, p, now);
  if (!(await sendEmail(p.email!, subject, html))) await release(db, "digest", p.id, kind);
}

export async function buildMorning(db: SupabaseClient, p: Profile, now: Date) {
  const today = londonToday(now);

  const dayStart = londonLocalToIso(`${today}T00:00`)!;
  const dayEnd = londonLocalToIso(`${addDays(today, 1)}T00:00`)!;
  const soon = addDays(today, 3);
  const [meetings, tasks, workouts, jobs, bills, learning, habits] = await Promise.all([
    db.from("meetings").select("title,starts_at,join_link").eq("user_id", p.id).eq("all_day", false).gte("starts_at", dayStart).lt("starts_at", dayEnd).order("starts_at"),
    db.from("tasks").select("title,due_date,priority").eq("user_id", p.id).neq("status", "done").lte("due_date", today).order("due_date").order("priority"),
    db.from("workouts").select("kind,notes,duration_min").eq("user_id", p.id).eq("day", today),
    db.from("job_applications").select("company,role,next_step,next_step_at").eq("user_id", p.id).gte("next_step_at", dayStart).lt("next_step_at", londonLocalToIso(`${addDays(soon, 1)}T00:00`)!).order("next_step_at"),
    db.from("money_items").select("name,amount_gbp,due_date").eq("user_id", p.id).eq("kind", "bill").eq("paid", false).eq("skipped", false).gte("due_date", today).lte("due_date", soon).order("due_date"),
    db.from("learning_items").select("title,progress_pct").eq("user_id", p.id).eq("done", false).eq("next_session", today),
    db.from("habits").select("title,weekdays,minutes").eq("user_id", p.id).eq("archived", false).order("created_at"),
  ]);
  const habitItems = (habits.data ?? [])
    .filter((h) => h.weekdays.includes(isoWeekday(today)))
    .map((h) => `${esc(h.title)}${h.minutes ? ` (${h.minutes} min)` : ""}`);

  const seen = new Set<string>();
  const meetingItems = (meetings.data ?? [])
    .filter((m) => !seen.has(`${m.title}|${m.starts_at}`) && seen.add(`${m.title}|${m.starts_at}`))
    .map((m) => `<strong>${formatTime(m.starts_at)}</strong> ${esc(m.title)}${link(m.join_link, "Join")}`);
  const taskItems = (tasks.data ?? []).map(
    (t) => `${esc(t.title)}${t.due_date && t.due_date < today ? ` <span style="color:#b91c1c">(overdue)</span>` : ""}`,
  );
  const KIND: Record<string, string> = { gym: "Gym", crossfit: "CrossFit", other: "Workout" };
  const workoutItems = (workouts.data ?? []).map(
    (w) => `${KIND[w.kind] ?? "Workout"}${w.notes ? `: ${esc(w.notes)}` : ""}${w.duration_min ? ` (${w.duration_min} min)` : ""}`,
  );
  const jobItems = (jobs.data ?? []).map(
    (j) => `${esc(j.company)}, ${esc(j.role)}: ${esc(j.next_step || "next step")} · ${formatDay(londonToday(new Date(j.next_step_at!)))} ${formatTime(j.next_step_at!)}`,
  );
  const billItems = (bills.data ?? []).map((b) => `${esc(b.name)} £${Number(b.amount_gbp).toFixed(2)} · due ${formatDay(b.due_date!)}`);

  const dayOfYear = Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${today.slice(0, 4)}-01-01T00:00:00Z`)) / 86_400_000);
  const name = p.display_name?.trim();
  const counts = [
    meetingItems.length && plural(meetingItems.length, "meeting"),
    taskItems.length && plural(taskItems.length, "task"),
    workoutItems.length && plural(workoutItems.length, "workout"),
    habitItems.length && plural(habitItems.length, "habit"),
    jobItems.length && plural(jobItems.length, "job step"),
    billItems.length && plural(billItems.length, "bill"),
  ].filter(Boolean) as string[];
  const eventItems = (await loadUpcoming(db, today, p.id)).upcoming.filter((u) => u.daysUntil === 0 || u.daysUntil <= u.remind_days);
  const firstMeeting = (meetings.data ?? [])[0];
  const recap = counts.length
    ? `Today you have ${counts.length > 1 ? `${counts.slice(0, -1).join(", ")} and ${counts.at(-1)}` : counts[0]}.` +
      (firstMeeting ? ` Your first meeting is at ${formatTime(firstMeeting.starts_at)}.` : "")
    : "Nothing is booked today, so you can choose where your energy goes.";
  const intro =
    `<p style="font-size:17px;margin:0 0 6px">Good morning${name ? `, ${esc(name)}` : ""}! ☀️</p>` +
    `<p style="margin:0 0 10px;color:#444"><em>${esc(MORNING_LINES[dayOfYear % MORNING_LINES.length])}</em></p>` +
    `<p style="margin:0 0 4px">${esc(recap)}</p>`;

  const body =
    intro +
    section("Meetings today", meetingItems) +
    section("Tasks due", taskItems) +
    section("Workout", workoutItems) +
    section("Habits", habitItems) +
    section("Job search, next 3 days", jobItems) +
    section("Bills, next 3 days", billItems) +
    section("Learning today", (learning.data ?? []).map((l) => `${esc(l.title)} (${l.progress_pct}%)`)) +
    section("Birthdays and events", eventItems.map(eventLine));

  const todayEvent = eventItems.find((u) => u.daysUntil === 0);
  return { subject: `${todayEvent ? `${KIND_EMOJI[todayEvent.kind]} ${todayEvent.title} today · ` : ""}Good morning${name ? `, ${name}` : ""}: your ${formatDay(today)}`, html: layout(formatDay(today), body) };
}

const EVENING_LINES = [
  "Whatever today looked like, you showed up. That counts.",
  "Rest is part of the plan. Switch off and recharge.",
  "Done is better than perfect. Be proud of what moved today.",
  "Tomorrow's 5am you will thank tonight's you for an early night.",
  "Small steps every day. Today was one of them.",
  "Let go of what didn't get done; it has a place on tomorrow's list.",
  "Good work today. Close the laptop and breathe.",
];

export async function eveningRecap(db: SupabaseClient, p: Profile, now: Date) {
  const kind = `recap-${londonToday(now)}`;
  if (!(await claim(db, p.id, "recap", p.id, kind))) return;
  const { subject, html } = await buildRecap(db, p, now);
  if (!(await sendEmail(p.email!, subject, html))) await release(db, "recap", p.id, kind);
}

export async function buildRecap(db: SupabaseClient, p: Profile, now: Date) {
  const today = londonToday(now);

  const tomorrow = addDays(today, 1);
  const dayStart = londonLocalToIso(`${today}T00:00`)!;
  const tomStart = londonLocalToIso(`${tomorrow}T00:00`)!;
  const tomEnd = londonLocalToIso(`${addDays(tomorrow, 1)}T00:00`)!;
  const [doneTasks, openTasks, workouts, tomMeetings, tomTasks, tomWorkouts, tomJobs, habits, habitChecks] = await Promise.all([
    db.from("tasks").select("title").eq("user_id", p.id).eq("status", "done").gte("done_at", dayStart).lt("done_at", tomStart),
    db.from("tasks").select("title,due_date").eq("user_id", p.id).neq("status", "done").lte("due_date", today).order("due_date"),
    db.from("workouts").select("kind,notes,done").eq("user_id", p.id).eq("day", today),
    db.from("meetings").select("title,starts_at,join_link").eq("user_id", p.id).eq("all_day", false).gte("starts_at", tomStart).lt("starts_at", tomEnd).order("starts_at"),
    db.from("tasks").select("title").eq("user_id", p.id).neq("status", "done").eq("due_date", tomorrow),
    db.from("workouts").select("kind,notes,duration_min").eq("user_id", p.id).eq("day", tomorrow),
    db.from("job_applications").select("company,role,next_step,next_step_at").eq("user_id", p.id).gte("next_step_at", tomStart).lt("next_step_at", tomEnd).order("next_step_at"),
    db.from("habits").select("id,title,weekdays").eq("user_id", p.id).eq("archived", false).order("created_at"),
    db.from("habit_checks").select("habit_id").eq("user_id", p.id).eq("day", today).eq("status", "done"),
  ]);
  const checked = new Set((habitChecks.data ?? []).map((c) => c.habit_id));
  const todaysHabits = (habits.data ?? []).filter((h) => h.weekdays.includes(isoWeekday(today)));

  const KIND: Record<string, string> = { gym: "Gym", crossfit: "CrossFit", other: "Workout" };
  const w = workouts.data ?? [];
  const done = [
    ...(doneTasks.data ?? []).map((t) => `✓ ${esc(t.title)}`),
    ...w.filter((x) => x.done).map((x) => `✓ ${KIND[x.kind] ?? "Workout"}${x.notes ? `: ${esc(x.notes)}` : ""}`),
    ...todaysHabits.filter((h) => checked.has(h.id)).map((h) => `✓ ${esc(h.title)}`),
  ];
  const open = [
    ...(openTasks.data ?? []).map((t) => `${esc(t.title)}${t.due_date! < today ? ` <span style="color:#b91c1c">(overdue)</span>` : ""}`),
    ...w.filter((x) => !x.done).map((x) => `${KIND[x.kind] ?? "Workout"}${x.notes ? `: ${esc(x.notes)}` : ""} (not ticked)`),
    ...todaysHabits.filter((h) => !checked.has(h.id)).map((h) => `${esc(h.title)} (not ticked; there's still time)`),
  ];
  const seen = new Set<string>();
  const tomorrowItems = [
    ...(tomMeetings.data ?? [])
      .filter((m) => !seen.has(`${m.title}|${m.starts_at}`) && seen.add(`${m.title}|${m.starts_at}`))
      .map((m) => `<strong>${formatTime(m.starts_at)}</strong> ${esc(m.title)}${link(m.join_link, "Join")}`),
    ...(tomJobs.data ?? []).map((j) => `<strong>${formatTime(j.next_step_at!)}</strong> ${esc(j.company)}, ${esc(j.role)}: ${esc(j.next_step || "next step")}`),
    ...(tomWorkouts.data ?? []).map((x) => `${KIND[x.kind] ?? "Workout"}${x.notes ? `: ${esc(x.notes)}` : ""}${x.duration_min ? ` (${x.duration_min} min)` : ""}`),
    ...(tomTasks.data ?? []).map((t) => `Task: ${esc(t.title)}`),
  ];

  const name = p.display_name?.trim();
  const dayOfYear = Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${today.slice(0, 4)}-01-01T00:00:00Z`)) / 86_400_000);
  const summary = `You finished ${plural(done.length, "thing")} today${open.length ? ` and ${plural(open.length, "item")} ${open.length === 1 ? "is" : "are"} still open` : ", and nothing is left open"}.`;
  const body =
    `<p style="font-size:17px;margin:0 0 6px">Good evening${name ? `, ${esc(name)}` : ""}! 🌙</p>` +
    `<p style="margin:0 0 10px">${esc(summary)}</p>` +
    section("Done today", done) +
    section("Still open (move or finish tomorrow)", open) +
    section(`Tomorrow, ${formatDay(tomorrow)}`, tomorrowItems.length ? tomorrowItems : ["Nothing booked yet."]) +
    `<p style="margin:16px 0 0;color:#444"><em>${esc(EVENING_LINES[dayOfYear % EVENING_LINES.length])}</em></p>`;

  return { subject: `Your day in review: ${formatDay(today)}`, html: layout(`${formatDay(today)}: recap`, body) };
}

export async function reminders(db: SupabaseClient, p: Profile, now: Date) {
  const nowIso = now.toISOString();
  const lines: string[] = [];
  const claimed: [string, string, string][] = [];

  const { data: meetings } = await db
    .from("meetings")
    .select("id,title,starts_at,join_link")
    .eq("user_id", p.id)
    .eq("all_day", false)
    .gt("starts_at", nowIso)
    .lte("starts_at", new Date(now.getTime() + (MEETING_LEAD_MIN + 5) * MIN).toISOString())
    .order("starts_at");
  const seen = new Set<string>();
  for (const m of meetings ?? []) {
    const key = `${m.title}|${m.starts_at}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (await claim(db, p.id, "meeting", m.id, "meeting-15m")) {
      claimed.push(["meeting", m.id, "meeting-15m"]);
      lines.push(`<strong>${formatTime(m.starts_at)}</strong> ${esc(m.title)}${link(m.join_link, "Join")}`);
    }
  }

  const { data: jobs } = await db
    .from("job_applications")
    .select("id,company,role,next_step,next_step_at")
    .eq("user_id", p.id)
    .gt("next_step_at", nowIso)
    .lte("next_step_at", new Date(now.getTime() + (JOB_LEAD_MIN + 5) * MIN).toISOString());
  for (const j of jobs ?? []) {
    const kind = `job-${j.next_step_at}`; // a new date/time gets its own reminder
    if (await claim(db, p.id, "job", j.id, kind)) {
      claimed.push(["job", j.id, kind]);
      lines.push(`<strong>${formatTime(j.next_step_at!)}</strong> ${esc(j.company)}, ${esc(j.role)}: ${esc(j.next_step || "next step")}`);
    }
  }

  const { data: tasks } = await db
    .from("tasks")
    .select("id,title,remind_at")
    .eq("user_id", p.id)
    .neq("status", "done")
    .gt("remind_at", new Date(now.getTime() - 30 * MIN).toISOString())
    .lte("remind_at", new Date(now.getTime() + 5 * MIN).toISOString());
  for (const t of tasks ?? []) {
    const kind = `task-${t.remind_at}`;
    if (await claim(db, p.id, "task", t.id, kind)) {
      claimed.push(["task", t.id, kind]);
      lines.push(`Task: ${esc(t.title)}`);
    }
  }

  // Bills: 2 days before (from 9am), 1 day before (from 9am), the night before (from 9pm),
  // and on the day itself (from 6pm) a "was it paid?" nudge. Every line has a "Yes, paid" link.
  const today = londonToday(now);
  const hour = londonHour(now);
  const { data: bills } = await db
    .from("money_items")
    .select("id,name,amount_gbp,due_date")
    .eq("user_id", p.id)
    .eq("kind", "bill")
    .eq("paid", false)
    .eq("skipped", false)
    .gte("due_date", today)
    .lte("due_date", addDays(today, 2))
    .order("due_date");
  for (const b of bills ?? []) {
    const days = b.due_date === today ? 0 : b.due_date === addDays(today, 1) ? 1 : 2;
    const step =
      days === 2 && hour >= BILL_MORNING_HOUR ? "2d"
      : days === 1 && hour >= BILL_NIGHT_HOUR ? "night"
      : days === 1 && hour >= BILL_MORNING_HOUR ? "1d"
      : days === 0 && hour >= BILL_ASK_HOUR ? "ask"
      : null;
    if (!step) continue;
    const kind = `bill-${step}-${b.due_date}`; // a new date gets its own reminders
    if (!(await claim(db, p.id, "bill", b.id, kind))) continue;
    claimed.push(["bill", b.id, kind]);
    const when = days === 2 ? `due in 2 days (${formatDay(b.due_date!)})` : days === 1 ? `due tomorrow (${formatDay(b.due_date!)})` : "was due today";
    const ask = days === 0 ? "Was it paid? " : "Paid already? ";
    lines.push(`💷 <strong>${esc(b.name)}</strong> £${Number(b.amount_gbp).toFixed(2)} ${when} · ${ask}<a href="${APP_URL}/money?pay=${b.id}">Yes, paid</a>`);
  }

  // Birthdays and events: if the morning email is off, send them as reminders from the morning hour instead.
  if (!p.digest_enabled && londonHour(now) >= p.digest_hour) {
    const { upcoming } = await loadUpcoming(db, londonToday(now), p.id);
    for (const u of upcoming.filter((x) => x.daysUntil === 0 || x.daysUntil === x.remind_days)) {
      const kind = `event-${u.date}-${u.daysUntil}`;
      if (await claim(db, p.id, "event", u.id, kind)) {
        claimed.push(["event", u.id, kind]);
        lines.push(eventLine(u));
      }
    }
  }

  if (!lines.length) return;
  const subject = lines.length === 1 ? `Reminder: ${lines[0].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/ · (Paid already|Was it paid)\?.*$/, "")}` : `${lines.length} reminders`;
  const ok = await sendEmail(p.email!, subject.slice(0, 120), layout("Coming up", section("Soon", lines)));
  if (!ok) for (const [a, b, c] of claimed) await release(db, a, b, c);
}

