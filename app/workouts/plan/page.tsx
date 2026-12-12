import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { addPlanItem, deletePlanItem, updatePlanItem } from "../actions";
import { Nav } from "../../nav";

export const dynamic = "force-dynamic";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function KindSelect({ value }: { value: string }) {
  return (
    <select name="kind" defaultValue={value}>
      <option value="gym">Gym</option>
      <option value="crossfit">CrossFit</option>
      <option value="other">Other</option>
    </select>
  );
}

function DaySelect({ value }: { value: number }) {
  return (
    <select name="weekday" defaultValue={String(value)}>
      {WEEKDAYS.map((d, i) => (
        <option key={d} value={i + 1}>{d}</option>
      ))}
    </select>
  );
}

export default async function WeeklyPlanPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("workout_plan")
    .select("id,weekday,kind,notes,duration_min")
    .order("weekday")
    .order("created_at");
  const plan = data ?? [];

  return (
    <>
      <Nav current="workouts" />
      <div className="row-between" style={{ alignItems: "baseline" }}>
        <h1>My weekly plan</h1>
        <Link href="/workouts">← Back to this week</Link>
      </div>
      <p className="meta">
        Your usual week. Change anything and press Save, or ✕ to remove it. On the Gym page, press
        &quot;Fill this week from my weekly plan&quot; to add these sessions to any week.
      </p>

      <section className="card">
        {plan.length === 0 ? (
          <p className="empty">No sessions yet. Add your first one below.</p>
        ) : (
          <ul className="items">
            {plan.map((p) => (
              <li key={p.id}>
                <form className="row grow" action={updatePlanItem} style={{ marginTop: 0 }}>
                  <input type="hidden" name="id" value={p.id} />
                  <DaySelect value={p.weekday} />
                  <KindSelect value={p.kind} />
                  <input name="notes" defaultValue={p.notes ?? ""} placeholder="Notes" style={{ flex: "1 1 140px" }} />
                  <input name="duration_min" type="number" min="5" step="5" defaultValue={p.duration_min ?? ""} placeholder="min" style={{ width: 80 }} />
                  <button>Save</button>
                </form>
                <form action={deletePlanItem}>
                  <input type="hidden" name="id" value={p.id} />
                  <button className="link" aria-label="Remove">✕</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>Add to my weekly plan</h2>
        <form className="row" action={addPlanItem} style={{ marginTop: 0 }}>
          <DaySelect value={1} />
          <KindSelect value="gym" />
          <input name="notes" placeholder="e.g. Upper body, WOD" style={{ flex: "1 1 140px" }} />
          <input name="duration_min" type="number" min="5" step="5" placeholder="min" style={{ width: 80 }} />
          <button>Add</button>
        </form>
      </section>
    </>
  );
}
