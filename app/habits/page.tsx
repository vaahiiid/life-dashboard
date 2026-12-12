import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { addDays, londonToday } from "@/lib/dates";
import { daysLabel, isoWeekday, streak, WEEKDAY_SHORT } from "@/lib/habits";
import { addHabit, toggleHabit } from "./actions";
import { Nav } from "../nav";

export const dynamic = "force-dynamic";

export default async function HabitsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const today = londonToday();
  const monday = addDays(today, 1 - isoWeekday(today));
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));

  const supabase = await createClient();
  const [{ data }, { data: checks }] = await Promise.all([
    supabase.from("habits").select("id,title,link,weekdays,minutes,archived").order("created_at"),
    supabase.from("habit_checks").select("habit_id,day").gte("day", addDays(today, -400)),
  ]);
  const all = data ?? [];
  const habits = all.filter((h) => (show === "archived" ? h.archived : !h.archived));
  const byHabit = new Map<string, Set<string>>();
  for (const c of checks ?? []) {
    const set = byHabit.get(c.habit_id) ?? new Set<string>();
    set.add(c.day);
    byHabit.set(c.habit_id, set);
  }

  return (
    <>
      <Nav current="habits" />
      <div className="row-between" style={{ alignItems: "baseline" }}>
        <h1>{show === "archived" ? "Paused habits" : "Habits"}</h1>
        <Link href={show === "archived" ? "/habits" : "/habits?show=archived"} className="meta">
          {show === "archived" ? "← Active habits" : `Paused (${all.filter((h) => h.archived).length})`}
        </Link>
      </div>

      {habits.length === 0 ? (
        <section className="card">
          <p className="empty">{show === "archived" ? "None paused." : "No habits yet. Add your first one below, e.g. brain training."}</p>
        </section>
      ) : (
        habits.map((h) => {
          const done = byHabit.get(h.id) ?? new Set<string>();
          const s = streak(h.weekdays, done, today);
          return (
            <section className="card" key={h.id}>
              <div className="row-between" style={{ alignItems: "baseline" }}>
                <Link href={`/habits/${h.id}`} className="title">
                  <strong>{h.title}</strong>
                </Link>
                <span className="meta">
                  {s > 0 ? `🔥 ${s} in a row` : "No streak yet"}
                </span>
              </div>
              <p className="meta" style={{ margin: "2px 0 8px" }}>
                {daysLabel(h.weekdays)}
                {h.minutes ? ` · ${h.minutes} min` : ""}
                {h.link && (
                  <>
                    {" · "}
                    <a href={h.link} target="_blank" rel="noreferrer">Open app</a>
                  </>
                )}
              </p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 6, textAlign: "center" }}>
                {week.map((d, i) => {
                  const planned = h.weekdays.includes(i + 1);
                  const ticked = done.has(d);
                  return (
                    <form action={toggleHabit} key={d}>
                      <input type="hidden" name="id" value={h.id} />
                      <input type="hidden" name="day" value={d} />
                      <input type="hidden" name="done" value={String(!ticked)} />
                      <div className="meta" style={{ fontWeight: d === today ? 700 : 400 }}>{WEEKDAY_SHORT[i]}</div>
                      <button
                        className="tick"
                        disabled={d > today}
                        aria-label={`${WEEKDAY_SHORT[i]}: ${ticked ? "done" : "not done"}`}
                        style={{ opacity: planned || ticked ? 1 : 0.35, margin: "2px auto 0" }}
                      >
                        {ticked ? "✓" : ""}
                      </button>
                    </form>
                  );
                })}
              </div>
            </section>
          );
        })
      )}

      {show !== "archived" && (
        <section className="card">
          <h2>Add a habit</h2>
          <form className="stack" action={addHabit}>
            <div className="row" style={{ marginTop: 0 }}>
              <input name="title" placeholder="e.g. Brain training, Meditation, Read 20 pages" required style={{ flex: "1 1 200px" }} />
              <input name="minutes" type="number" min="1" placeholder="min" style={{ width: 80 }} />
            </div>
            <input name="link" type="url" placeholder="Link to the app or website (optional)" />
            <div className="row" style={{ marginTop: 0, gap: 10 }}>
              {WEEKDAY_SHORT.map((d, i) => (
                <label key={d} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <input type="checkbox" name="weekdays" value={i + 1} defaultChecked /> {d}
                </label>
              ))}
            </div>
            <button>Add habit</button>
          </form>
        </section>
      )}
    </>
  );
}
