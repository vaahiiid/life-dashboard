import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AREAS, AREA_LABELS } from "@/lib/areas";
import { upcomingQuarters } from "@/lib/quarters";
import { deleteGoal, updateGoal } from "../actions";
import { Nav } from "../../nav";

export const dynamic = "force-dynamic";

export default async function EditGoalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: g }, { data: tasks }] = await Promise.all([
    supabase.from("goals").select("id,title,area,quarter,target,progress_pct,notes,done_at").eq("id", id).maybeSingle(),
    supabase.from("tasks").select("id,title,status").eq("goal_id", id).order("created_at"),
  ]);
  if (!g) notFound();
  const quarters = upcomingQuarters();
  if (g.quarter && !quarters.includes(g.quarter)) quarters.unshift(g.quarter);

  return (
    <>
      <Nav current="goals" />
      <h1>Edit goal</h1>
      <section className="card">
        <form className="stack" action={updateGoal}>
          <input type="hidden" name="id" value={g.id} />
          <label>
            Goal
            <input name="title" defaultValue={g.title} required />
          </label>
          <div className="row" style={{ marginTop: 0 }}>
            <label>
              Area
              <select name="area" defaultValue={g.area}>
                {AREAS.map((a) => (
                  <option key={a} value={a}>{AREA_LABELS[a]}</option>
                ))}
              </select>
            </label>
            <label>
              Deadline
              <select name="quarter" defaultValue={g.quarter ?? ""}>
                <option value="">No deadline</option>
                {quarters.map((q) => (
                  <option key={q} value={q}>End of {q.replace("-", " ")}</option>
                ))}
              </select>
            </label>
            <label>
              Progress %
              <input name="progress_pct" type="number" min="0" max="100" step="5" defaultValue={g.progress_pct} style={{ width: 90 }} />
            </label>
          </div>
          <label>
            Target (how you&apos;ll know it&apos;s done)
            <input name="target" defaultValue={g.target ?? ""} />
          </label>
          <label>
            Notes
            <textarea name="notes" defaultValue={g.notes ?? ""} rows={3} />
          </label>
          <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <input type="checkbox" name="done" defaultChecked={!!g.done_at} /> Achieved
          </label>
          <div className="row-between">
            <Link href="/goals">Cancel</Link>
            <button>Save</button>
          </div>
        </form>
      </section>

      <section className="card">
        <h2>Tasks for this goal</h2>
        {(tasks ?? []).length === 0 ? (
          <p className="empty" style={{ whiteSpace: "normal" }}>
            None yet. Open any task and choose this goal under &quot;Goal&quot;.
          </p>
        ) : (
          <ul className="items">
            {tasks!.map((t) => (
              <li key={t.id}>
                <Link href={`/tasks/${t.id}`} className="grow" style={t.status === "done" ? { textDecoration: "line-through", color: "var(--muted)" } : undefined}>
                  {t.title}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form action={deleteGoal}>
        <input type="hidden" name="id" value={g.id} />
        <button className="danger">Delete goal</button>
      </form>
    </>
  );
}
