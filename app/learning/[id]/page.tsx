import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { deleteLearning, updateLearning } from "../actions";
import { Nav } from "../../nav";

export const dynamic = "force-dynamic";

export default async function EditLearningPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: i }, { data: goals }] = await Promise.all([
    supabase.from("learning_items").select("id,title,kind,progress_pct,next_session,link,done,notes,goal_id").eq("id", id).maybeSingle(),
    supabase.from("goals").select("id,title").is("done_at", null).order("created_at"),
  ]);
  if (!i) notFound();

  return (
    <>
      <Nav current="learning" />
      <h1>Edit {i.title}</h1>
      <section className="card">
        <form className="stack" action={updateLearning}>
          <input type="hidden" name="id" value={i.id} />
          <label>
            Title
            <input name="title" defaultValue={i.title} required />
          </label>
          <div className="row" style={{ marginTop: 0 }}>
            <label>
              Type
              <select name="kind" defaultValue={i.kind}>
                <option value="course">Course</option>
                <option value="book">Book</option>
                <option value="skill">Skill</option>
              </select>
            </label>
            <label>
              Progress %
              <input name="progress_pct" type="number" min="0" max="100" step="5" defaultValue={i.progress_pct} style={{ width: 90 }} />
            </label>
            <label>
              Next session
              <input name="next_session" type="date" defaultValue={i.next_session ?? ""} />
            </label>
          </div>
          <label>
            Link
            <input name="link" type="url" defaultValue={i.link ?? ""} />
          </label>
          <label>
            Linked goal (optional)
            <select name="goal_id" defaultValue={i.goal_id ?? ""}>
              <option value="">None</option>
              {(goals ?? []).map((g) => (
                <option key={g.id} value={g.id}>{g.title}</option>
              ))}
            </select>
          </label>
          <label>
            Notes
            <textarea name="notes" defaultValue={i.notes ?? ""} rows={3} />
          </label>
          <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <input type="checkbox" name="done" defaultChecked={i.done} /> Finished
          </label>
          <div className="row-between">
            <Link href="/learning">Cancel</Link>
            <button>Save</button>
          </div>
        </form>
      </section>
      <form action={deleteLearning}>
        <input type="hidden" name="id" value={i.id} />
        <button className="danger">Delete</button>
      </form>
    </>
  );
}
