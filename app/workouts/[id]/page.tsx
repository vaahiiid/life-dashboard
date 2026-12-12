import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { deleteWorkoutAndReturn, updateWorkout } from "../actions";
import { Nav } from "../../nav";

export const dynamic = "force-dynamic";

export default async function EditWorkoutPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: w } = await supabase
    .from("workouts")
    .select("id,day,kind,done,notes,duration_min")
    .eq("id", id)
    .maybeSingle();
  if (!w) notFound();

  return (
    <>
      <Nav current="workouts" />
      <h1>Edit session</h1>
      <section className="card">
        <form className="stack" action={updateWorkout}>
          <input type="hidden" name="id" value={w.id} />
          <div className="row" style={{ marginTop: 0 }}>
            <label>
              Day
              <input type="date" name="day" defaultValue={w.day} required />
            </label>
            <label>
              Type
              <select name="kind" defaultValue={w.kind}>
                <option value="gym">Gym</option>
                <option value="crossfit">CrossFit</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label>
              Minutes
              <input name="duration_min" type="number" min="5" step="5" defaultValue={w.duration_min ?? ""} style={{ width: 90 }} />
            </label>
          </div>
          <label>
            Notes
            <input name="notes" defaultValue={w.notes ?? ""} placeholder="e.g. Legs, WOD, 5k run" />
          </label>
          <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <input type="checkbox" name="done" defaultChecked={w.done} /> Done
          </label>
          <div className="row-between">
            <Link href={`/workouts?week=${w.day}`}>Cancel</Link>
            <button>Save</button>
          </div>
        </form>
      </section>
      <form action={deleteWorkoutAndReturn}>
        <input type="hidden" name="id" value={w.id} />
        <button className="danger">Delete session</button>
      </form>
    </>
  );
}
