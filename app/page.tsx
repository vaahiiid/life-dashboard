import Link from "next/link";
import { isoWeekday } from "@/lib/habits";
import { toggleHabit } from "./habits/actions";
import { createClient } from "@/lib/supabase/server";
import { syncCalendars } from "@/lib/calendar";
import { addDays, formatDay, formatTime, londonToday } from "@/lib/dates";
import { addTask, completeTask } from "./actions";
import { Nav } from "./nav";
import { AREA_LABELS } from "@/lib/areas";

export const dynamic = "force-dynamic";

export default async function TodayPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) await syncCalendars(supabase, user.id); // refreshes at most every 10 minutes
  const today = londonToday();
  const tomorrow = addDays(today, 1);
  const soon = addDays(today, 3);
  const dayStart = new Date(`${today}T00:00:00Z`);
  dayStart.setUTCHours(dayStart.getUTCHours() - 2); // covers BST; filtered precisely below

  const [meetings, tasks, workouts, jobs, bills, learning, habits, habitChecks] = await Promise.all([
    supabase
      .from("meetings")
      .select("id,title,starts_at,join_link")
      .gte("starts_at", dayStart.toISOString())
      .lt("starts_at", `${tomorrow}T02:00:00Z`)
      .order("starts_at"),
    supabase
      .from("tasks")
      .select("id,title,area,due_date,priority")
      .neq("status", "done")
      .lte("due_date", today)
      .order("priority")
      .order("due_date"),
    supabase.from("workouts").select("id,kind,done,notes").eq("day", today),
    supabase
      .from("job_applications")
      .select("id,company,role,next_step,next_step_at")
      .in("stage", ["applied", "interview", "offer"])
      .not("next_step_at", "is", null)
      .lte("next_step_at", `${soon}T23:59:59Z`)
      .order("next_step_at"),
    supabase
      .from("money_items")
      .select("id,name,amount_gbp,due_date")
      .eq("kind", "bill")
      .eq("paid", false)
      .lte("due_date", soon)
      .order("due_date"),
    supabase
      .from("learning_items")
      .select("id,title,progress_pct")
      .eq("done", false)
      .eq("next_session", today),
    supabase.from("habits").select("id,title,link,weekdays").eq("archived", false).order("created_at"),
    supabase.from("habit_checks").select("habit_id").eq("day", today),
  ]);
  const wd = isoWeekday(today);
  const todaysHabits = (habits.data ?? []).filter((h) => h.weekdays.includes(wd));
  const habitDone = new Set((habitChecks.data ?? []).map((c) => c.habit_id));

  // Same event can arrive from two connected calendars (e.g. an invite you also accepted): show it once.
  const seen = new Set<string>();
  const todaysMeetings = (meetings.data ?? []).filter((m) => {
    if (londonToday(new Date(m.starts_at)) !== today) return false;
    const key = `${m.title}|${m.starts_at}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return (
    <>
      <Nav current="today" />
      <h1>{formatDay(today)}</h1>

      <section className="card">
        <h2>Meetings</h2>
        {todaysMeetings.length === 0 ? (
          <p className="empty">No meetings today.</p>
        ) : (
          <ul className="items">
            {todaysMeetings.map((m) => (
              <li key={m.id}>
                <span className="time">{formatTime(m.starts_at)}</span>
                <span className="grow">{m.title}</span>
                {m.join_link && (
                  <a href={m.join_link} target="_blank" rel="noreferrer">
                    Join
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>Tasks</h2>
        {(tasks.data ?? []).length === 0 ? (
          <p className="empty">Nothing due today.</p>
        ) : (
          <ul className="items">
            {tasks.data!.map((t) => (
              <li key={t.id}>
                <form action={completeTask}>
                  <input type="hidden" name="id" value={t.id} />
                  <button className="tick" aria-label="Mark done">✓</button>
                </form>
                <span className="grow">{t.title}</span>
                {t.due_date && t.due_date < today && <span className="overdue">overdue</span>}
                <span className="time">{AREA_LABELS[t.area as keyof typeof AREA_LABELS]}</span>
              </li>
            ))}
          </ul>
        )}
        <form className="row" action={addTask}>
          <input name="title" placeholder="Add a task" required />
          <select name="area" defaultValue="personal">
            {Object.entries(AREA_LABELS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <input type="date" name="due_date" defaultValue={today} />
          <button>Add</button>
        </form>
      </section>

      <section className="card">
        <h2>Workout · <a href="/workouts">plan</a></h2>
        {(workouts.data ?? []).length === 0 ? (
          <p className="empty">Rest day, or nothing planned.</p>
        ) : (
          <ul className="items">
            {workouts.data!.map((w) => (
              <li key={w.id}>
                <span className="grow">
                  {w.kind === "crossfit" ? "CrossFit" : w.kind === "gym" ? "Gym" : "Other"}
                  {w.notes ? `: ${w.notes}` : ""}
                </span>
                <span className="time">{w.done ? "done" : "planned"}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>Job search, next 3 days</h2>
        {(jobs.data ?? []).length === 0 ? (
          <p className="empty">No steps due.</p>
        ) : (
          <ul className="items">
            {jobs.data!.map((j) => (
              <li key={j.id}>
                <span className="grow">
                  {j.company}, {j.role}: {j.next_step}
                </span>
                <span className="time">{formatTime(j.next_step_at!)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {todaysHabits.length > 0 && (
        <section className="card">
          <h2>
            <Link href="/habits">Habits today</Link>
          </h2>
          <ul className="items">
            {todaysHabits.map((h) => (
              <li key={h.id}>
                <form action={toggleHabit}>
                  <input type="hidden" name="id" value={h.id} />
                  <input type="hidden" name="day" value={today} />
                  <input type="hidden" name="done" value={String(!habitDone.has(h.id))} />
                  <button className="tick" aria-label={habitDone.has(h.id) ? "Mark not done" : "Mark done"}>
                    {habitDone.has(h.id) ? "✓" : ""}
                  </button>
                </form>
                <span className="grow" style={habitDone.has(h.id) ? { textDecoration: "line-through", color: "var(--muted)" } : undefined}>
                  {h.title}
                </span>
                {h.link && (
                  <a href={h.link} target="_blank" rel="noreferrer" className="meta">Open</a>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(learning.data ?? []).length > 0 && (
        <section className="card">
          <h2>
            <Link href="/learning">Learning today</Link>
          </h2>
          <ul className="items">
            {learning.data!.map((l) => (
              <li key={l.id}>
                <Link href={`/learning/${l.id}`} className="grow">{l.title}</Link>
                <span className="meta">{l.progress_pct}%</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <h2>
          <Link href="/money">Bills due, next 3 days</Link>
        </h2>
        {(bills.data ?? []).length === 0 ? (
          <p className="empty">None.</p>
        ) : (
          <ul className="items">
            {bills.data!.map((b) => (
              <li key={b.id}>
                <span className="grow">{b.name}</span>
                <span>£{Number(b.amount_gbp).toFixed(2)}</span>
                <span className="time">{b.due_date && b.due_date < today ? "overdue" : b.due_date}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
