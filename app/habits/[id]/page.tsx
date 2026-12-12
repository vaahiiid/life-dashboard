import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { WEEKDAY_SHORT } from "@/lib/habits";
import { deleteHabit, updateHabit } from "../actions";
import { Nav } from "../../nav";

export const dynamic = "force-dynamic";

export default async function EditHabitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: h } = await supabase.from("habits").select("id,title,link,weekdays,minutes,notes,archived").eq("id", id).maybeSingle();
  if (!h) notFound();

  return (
    <>
      <Nav current="habits" />
      <h1>Edit habit</h1>
      <section className="card">
        <form className="stack" action={updateHabit}>
          <input type="hidden" name="id" value={h.id} />
          <div className="row" style={{ marginTop: 0 }}>
            <label style={{ flex: "1 1 200px" }}>
              Habit
              <input name="title" defaultValue={h.title} required />
            </label>
            <label>
              Minutes
              <input name="minutes" type="number" min="1" defaultValue={h.minutes ?? ""} style={{ width: 90 }} />
            </label>
          </div>
          <label>
            Link to the app or website
            <input name="link" type="url" defaultValue={h.link ?? ""} />
          </label>
          <div>
            <div className="meta" style={{ marginBottom: 4 }}>Which days</div>
            <div className="row" style={{ marginTop: 0, gap: 10 }}>
              {WEEKDAY_SHORT.map((d, i) => (
                <label key={d} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <input type="checkbox" name="weekdays" value={i + 1} defaultChecked={h.weekdays.includes(i + 1)} /> {d}
                </label>
              ))}
            </div>
          </div>
          <label>
            Notes
            <textarea name="notes" defaultValue={h.notes ?? ""} rows={2} />
          </label>
          <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <input type="checkbox" name="archived" defaultChecked={h.archived} /> Pause this habit (hide it, keep its history)
          </label>
          <div className="row-between">
            <Link href="/habits">Cancel</Link>
            <button>Save</button>
          </div>
        </form>
      </section>
      <form action={deleteHabit}>
        <input type="hidden" name="id" value={h.id} />
        <button className="danger">Delete habit and its history</button>
      </form>
    </>
  );
}
