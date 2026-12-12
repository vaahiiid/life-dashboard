import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatShortDate, formatTime, londonToday } from "@/lib/dates";
import { addJob } from "./actions";
import { Nav } from "../nav";

export const dynamic = "force-dynamic";

const STAGE_LABELS: Record<string, string> = {
  applied: "Applied",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

export default async function JobsPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("job_applications")
    .select("id,company,role,stage,next_step,next_step_at,applied_on")
    .order("next_step_at", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });
  const jobs = data ?? [];
  const active = jobs.filter((j) => ["applied", "interview", "offer"].includes(j.stage));
  const closed = jobs.filter((j) => !["applied", "interview", "offer"].includes(j.stage));

  const row = (j: (typeof jobs)[number]) => (
    <li key={j.id}>
      <Link href={`/jobs/${j.id}`} className="title grow">
        <strong>{j.company}</strong>, {j.role}
        {j.next_step && (
          <>
            <br />
            <span className="meta">
              Next: {j.next_step}
              {j.next_step_at &&
                ` · ${formatShortDate(londonToday(new Date(j.next_step_at)))} ${formatTime(j.next_step_at)}`}
            </span>
          </>
        )}
      </Link>
      <span className="meta">{STAGE_LABELS[j.stage]}</span>
    </li>
  );

  return (
    <>
      <Nav current="jobs" />
      <h1>Job search</h1>

      <section className="card">
        <form className="row" action={addJob} style={{ marginTop: 0 }}>
          <input name="company" placeholder="Company" required style={{ flex: "1 1 140px" }} />
          <input name="role" placeholder="Role" required style={{ flex: "1 1 140px" }} />
          <input type="date" name="applied_on" aria-label="Applied on" />
          <input name="job_link" type="url" placeholder="Job link (optional)" style={{ flex: "1 1 200px" }} />
          <button>Add</button>
        </form>
      </section>

      <section className="card">
        <h2>Active ({active.length})</h2>
        {active.length ? <ul className="items">{active.map(row)}</ul> : <p className="empty">No active applications.</p>}
      </section>

      {closed.length > 0 && (
        <section className="card">
          <h2>Closed ({closed.length})</h2>
          <ul className="items">{closed.map(row)}</ul>
        </section>
      )}
    </>
  );
}
