import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { addDays, formatShortDate, londonToday } from "@/lib/dates";
import { addWorkout, copyLastWeek, deleteWorkout, fillWeekFromPlan, toggleWorkout } from "./actions";
import { Nav } from "../nav";

export const dynamic = "force-dynamic";

const KIND_LABELS: Record<string, string> = { gym: "Gym", crossfit: "CrossFit", other: "Other" };

function mondayOf(isoDate: string) {
  const dow = new Date(`${isoDate}T12:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(isoDate, dow === 0 ? -6 : 1 - dow);
}

export default async function WorkoutsPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { week: w } = await searchParams;
  const today = londonToday();
  const week = w && /^\d{4}-\d{2}-\d{2}$/.test(w) ? mondayOf(w) : mondayOf(today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));

  const supabase = await createClient();
  const { data } = await supabase
    .from("workouts")
    .select("id,day,kind,done,notes,duration_min")
    .gte("day", week)
    .lt("day", addDays(week, 7))
    .order("day")
    .order("created_at");
  const workouts = data ?? [];
  const planned = workouts.length;
  const done = workouts.filter((x) => x.done).length;

  return (
    <>
      <Nav current="workouts" />
      <div className="row-between" style={{ alignItems: "baseline" }}>
        <h1>Week of {formatShortDate(week)}</h1>
        <span className="meta">
          <Link href={`/workouts?week=${addDays(week, -7)}`}>← Prev</Link>
          {"  ·  "}
          <Link href="/workouts">This week</Link>
          {"  ·  "}
          <Link href={`/workouts?week=${addDays(week, 7)}`}>Next →</Link>
        </span>
      </div>

      <div className="row-between">
        <p className="meta">
          {done} of {planned} sessions done this week
        </p>
        <Link href="/workouts/plan">My weekly plan</Link>
      </div>

      {days.map((day) => {
        const list = workouts.filter((x) => x.day === day);
        return (
          <section className="card" key={day} style={day === today ? { borderColor: "var(--accent)" } : undefined}>
            <h2>
              {formatShortDate(day)}
              {day === today ? " · today" : ""}
            </h2>
            {list.length === 0 ? (
              <p className="empty">Rest</p>
            ) : (
              <ul className="items">
                {list.map((x) => (
                  <li key={x.id}>
                    <form action={toggleWorkout}>
                      <input type="hidden" name="id" value={x.id} />
                      <input type="hidden" name="done" value={String(!x.done)} />
                      <button className="tick" aria-label={x.done ? "Mark not done" : "Mark done"}>
                        {x.done ? "✓" : ""}
                      </button>
                    </form>
                    <span className="grow" style={x.done ? { textDecoration: "line-through", color: "var(--muted)" } : undefined}>
                      <strong>{KIND_LABELS[x.kind]}</strong>
                      {x.notes ? `: ${x.notes}` : ""}
                    </span>
                    {x.duration_min && <span className="meta">{x.duration_min} min</span>}
                    <Link className="meta" href={`/workouts/${x.id}`}>Edit</Link>
                    <form action={deleteWorkout}>
                      <input type="hidden" name="id" value={x.id} />
                      <button className="link" aria-label="Delete">✕</button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}

      <section className="card">
        <h2>Plan a session</h2>
        <form className="row" action={addWorkout} style={{ marginTop: 0 }}>
          <select name="day" defaultValue={days.includes(today) ? today : week}>
            {days.map((d) => (
              <option key={d} value={d}>{formatShortDate(d)}</option>
            ))}
          </select>
          <select name="kind" defaultValue="gym">
            <option value="gym">Gym</option>
            <option value="crossfit">CrossFit</option>
            <option value="other">Other</option>
          </select>
          <input name="notes" placeholder="e.g. Legs, WOD, 5k run" style={{ flex: "1 1 160px" }} />
          <input name="duration_min" type="number" min="5" step="5" placeholder="min" style={{ width: 80 }} />
          <button>Add</button>
        </form>
        <div className="row" style={{ marginTop: 10, gap: 16 }}>
          <form action={fillWeekFromPlan}>
            <input type="hidden" name="week" value={week} />
            <button className="link">Fill this week from my weekly plan</button>
          </form>
          <form action={copyLastWeek}>
            <input type="hidden" name="week" value={week} />
            <button className="link">Copy last week into this week</button>
          </form>
        </div>
      </section>
    </>
  );
}
