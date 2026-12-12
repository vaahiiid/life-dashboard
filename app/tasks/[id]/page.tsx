import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AREAS, AREA_LABELS } from "@/lib/areas";
import { isoToLondonLocal } from "@/lib/dates";
import { deleteTask, updateTask } from "../../actions";
import { Nav } from "../../nav";

export const dynamic = "force-dynamic";

export default async function EditTaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: t }, { data: goals }] = await Promise.all([
    supabase.from("tasks").select("id,title,area,priority,status,due_date,remind_at,notes,goal_id").eq("id", id).maybeSingle(),
    supabase.from("goals").select("id,title").is("done_at", null).order("created_at"),
  ]);
  if (!t) notFound();

  return (
    <>
      <Nav current="tasks" />
      <h1>Edit task</h1>
      <section className="card">
        <form className="stack" action={updateTask}>
          <input type="hidden" name="id" value={t.id} />
          <label>
            Title
            <input name="title" defaultValue={t.title} required />
          </label>
          <div className="row" style={{ marginTop: 0 }}>
            <label>
              Area
              <select name="area" defaultValue={t.area}>
                {AREAS.map((a) => (
                  <option key={a} value={a}>{AREA_LABELS[a]}</option>
                ))}
              </select>
            </label>
            <label>
              Priority
              <select name="priority" defaultValue={String(t.priority)}>
                <option value="1">High</option>
                <option value="2">Normal</option>
                <option value="3">Low</option>
              </select>
            </label>
            <label>
              Status
              <select name="status" defaultValue={t.status}>
                <option value="todo">To do</option>
                <option value="doing">Doing</option>
                <option value="done">Done</option>
              </select>
            </label>
          </div>
          <div className="row" style={{ marginTop: 0 }}>
            <label>
              Due date
              <input type="date" name="due_date" defaultValue={t.due_date ?? ""} />
            </label>
            <label>
              Remind me at (UK time)
              <input type="datetime-local" name="remind_at" defaultValue={isoToLondonLocal(t.remind_at)} />
            </label>
          </div>
          <label>
            Notes
            <textarea name="notes" defaultValue={t.notes ?? ""} />
          </label>
          <label>
            Goal (optional)
            <select name="goal_id" defaultValue={t.goal_id ?? ""}>
              <option value="">None</option>
              {(goals ?? []).map((g) => (
                <option key={g.id} value={g.id}>{g.title}</option>
              ))}
            </select>
          </label>
          <div className="row-between">
            <Link href="/tasks">Cancel</Link>
            <button>Save</button>
          </div>
        </form>
      </section>
      <form action={deleteTask}>
        <input type="hidden" name="id" value={t.id} />
        <button className="danger">Delete task</button>
      </form>
    </>
  );
}
