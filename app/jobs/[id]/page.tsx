import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isoToLondonLocal } from "@/lib/dates";
import { deleteJob, updateJob } from "../actions";
import { Nav } from "../../nav";

export const dynamic = "force-dynamic";

export default async function EditJobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: j } = await supabase
    .from("job_applications")
    .select("id,company,role,stage,applied_on,next_step,next_step_at,job_link")
    .eq("id", id)
    .maybeSingle();
  if (!j) notFound();

  return (
    <>
      <Nav current="jobs" />
      <h1>
        {j.company}, {j.role}
      </h1>
      <section className="card">
        <form className="stack" action={updateJob}>
          <input type="hidden" name="id" value={j.id} />
          <div className="row" style={{ marginTop: 0 }}>
            <label>
              Company
              <input name="company" defaultValue={j.company} required />
            </label>
            <label>
              Role
              <input name="role" defaultValue={j.role} required />
            </label>
          </div>
          <div className="row" style={{ marginTop: 0 }}>
            <label>
              Stage
              <select name="stage" defaultValue={j.stage}>
                <option value="applied">Applied</option>
                <option value="interview">Interview</option>
                <option value="offer">Offer</option>
                <option value="rejected">Rejected</option>
                <option value="withdrawn">Withdrawn</option>
              </select>
            </label>
            <label>
              Applied on
              <input type="date" name="applied_on" defaultValue={j.applied_on ?? ""} />
            </label>
          </div>
          <label>
            Next step
            <input name="next_step" defaultValue={j.next_step ?? ""} placeholder="e.g. First interview, send portfolio" />
          </label>
          <label>
            Next step date and time (UK time)
            <input type="datetime-local" name="next_step_at" defaultValue={isoToLondonLocal(j.next_step_at)} />
          </label>
          <label>
            Job link
            <input name="job_link" type="url" defaultValue={j.job_link ?? ""} />
          </label>
          <div className="row-between">
            <Link href="/jobs">Cancel</Link>
            <button>Save</button>
          </div>
        </form>
      </section>
      {j.job_link && (
        <p>
          <a href={j.job_link} target="_blank" rel="noreferrer">Open job advert</a>
        </p>
      )}
      <form action={deleteJob}>
        <input type="hidden" name="id" value={j.id} />
        <button className="danger">Delete application</button>
      </form>
    </>
  );
}
