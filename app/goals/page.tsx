import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { AREAS, AREA_LABELS, type Area } from "@/lib/areas";
import { upcomingQuarters } from "@/lib/quarters";
import { addGoal, setGoalProgress } from "./actions";
import { Nav } from "../nav";
import { Bar } from "@/components/bar";

export const dynamic = "force-dynamic";

export default async function GoalsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const supabase = await createClient();
  const [{ data }, { data: tasks }] = await Promise.all([
    supabase.from("goals").select("id,title,area,quarter,target,progress_pct,done_at").order("quarter", { nullsFirst: false }).order("created_at"),
    supabase.from("tasks").select("goal_id,status").not("goal_id", "is", null),
  ]);
  const all = data ?? [];
  const goals = show === "done" ? all.filter((g) => g.done_at) : all.filter((g) => !g.done_at);
  const taskCount = new Map<string, { done: number; total: number }>();
  for (const t of tasks ?? []) {
    const c = taskCount.get(t.goal_id!) ?? { done: 0, total: 0 };
    c.total++;
    if (t.status === "done") c.done++;
    taskCount.set(t.goal_id!, c);
  }
  const quarters = upcomingQuarters();

  return (
    <>
      <Nav current="goals" />
      <div className="row-between" style={{ alignItems: "baseline" }}>
        <h1>{show === "done" ? "Achieved goals" : "Goals"}</h1>
        <Link href={show === "done" ? "/goals" : "/goals?show=done"} className="meta">
          {show === "done" ? "← Current goals" : `Achieved (${all.filter((g) => g.done_at).length})`}
        </Link>
      </div>

      {goals.length === 0 && (
        <section className="card">
          <p className="empty">{show === "done" ? "Nothing achieved yet. Soon!" : "No goals yet. Add your first one below."}</p>
        </section>
      )}

      {AREAS.map((area: Area) => {
        const list = goals.filter((g) => g.area === area);
        if (!list.length) return null;
        return (
          <section className="card" key={area}>
            <h2>{AREA_LABELS[area]}</h2>
            <ul className="items">
              {list.map((g) => {
                const c = taskCount.get(g.id);
                return (
                  <li key={g.id} style={{ display: "block" }}>
                    <div className="row-between">
                      <Link href={`/goals/${g.id}`} className="title">
                        <strong>{g.title}</strong>
                      </Link>
                      <span className="meta">
                        {g.quarter ?? ""}
                        {c ? ` · tasks ${c.done}/${c.total}` : ""}
                      </span>
                    </div>
                    {g.target && <div className="meta" style={{ whiteSpace: "normal" }}>Target: {g.target}</div>}
                    <Bar value={g.progress_pct} />
                    {!g.done_at && (
                      <form action={setGoalProgress} className="row" style={{ marginTop: 6, gap: 6 }}>
                        <input type="hidden" name="id" value={g.id} />
                        {[0, 25, 50, 75, 100].map((v) => (
                          <button key={v} name="progress_pct" value={v} className={`chip${g.progress_pct === v ? " on" : ""}`}>
                            {v === 100 ? "Done ✓" : `${v}%`}
                          </button>
                        ))}
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      {show !== "done" && (
        <section className="card">
          <h2>Add a goal</h2>
          <form className="stack" action={addGoal}>
            <input name="title" placeholder="e.g. Get a new job, Save £5,000, Run 10k" required />
            <div className="row" style={{ marginTop: 0 }}>
              <select name="area" defaultValue="personal">
                {AREAS.map((a) => (
                  <option key={a} value={a}>{AREA_LABELS[a]}</option>
                ))}
              </select>
              <select name="quarter" defaultValue={quarters[0]}>
                <option value="">No deadline</option>
                {quarters.map((q) => (
                  <option key={q} value={q}>By end of {q.replace("-", " ")}</option>
                ))}
              </select>
            </div>
            <input name="target" placeholder="How will you know it's done? e.g. Signed offer letter" />
            <button>Add goal</button>
          </form>
        </section>
      )}
    </>
  );
}
