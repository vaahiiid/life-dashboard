import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatShortDate, londonToday } from "@/lib/dates";
import { addLearning, nudgeLearning } from "./actions";
import { Nav } from "../nav";
import { Bar } from "@/components/bar";

export const dynamic = "force-dynamic";

const KIND_LABELS: Record<string, string> = { course: "Course", book: "Book", skill: "Skill" };

export default async function LearningPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const today = londonToday();
  const supabase = await createClient();
  const { data } = await supabase
    .from("learning_items")
    .select("id,title,kind,progress_pct,next_session,link,done")
    .order("next_session", { nullsFirst: false })
    .order("created_at");
  const all = data ?? [];
  const items = show === "done" ? all.filter((i) => i.done) : all.filter((i) => !i.done);

  return (
    <>
      <Nav current="learning" />
      <div className="row-between" style={{ alignItems: "baseline" }}>
        <h1>{show === "done" ? "Finished" : "Learning"}</h1>
        <Link href={show === "done" ? "/learning" : "/learning?show=done"} className="meta">
          {show === "done" ? "← In progress" : `Finished (${all.filter((i) => i.done).length})`}
        </Link>
      </div>

      <section className="card">
        {items.length === 0 ? (
          <p className="empty">{show === "done" ? "Nothing finished yet." : "Nothing yet. Add a course, book or skill below."}</p>
        ) : (
          <ul className="items">
            {items.map((i) => (
              <li key={i.id} style={{ display: "block" }}>
                <div className="row-between">
                  <Link href={`/learning/${i.id}`} className="title">
                    <strong>{i.title}</strong>
                  </Link>
                  <span className="meta">
                    {KIND_LABELS[i.kind]} · {i.progress_pct}%
                  </span>
                </div>
                <Bar value={i.progress_pct} />
                <div className="row-between" style={{ marginTop: 6 }}>
                  <span className="meta">
                    {i.next_session
                      ? `Next session: ${i.next_session === today ? "today" : formatShortDate(i.next_session)}${i.next_session < today ? " (missed)" : ""}`
                      : "No session planned"}
                    {i.link && (
                      <>
                        {" · "}
                        <a href={i.link} target="_blank" rel="noreferrer">Open</a>
                      </>
                    )}
                  </span>
                  {!i.done && (
                    <form action={nudgeLearning} className="row" style={{ marginTop: 0, gap: 6 }}>
                      <input type="hidden" name="id" value={i.id} />
                      <button name="step" value="-10" className="chip">−10%</button>
                      <button name="step" value="10" className="chip">+10%</button>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {show !== "done" && (
        <section className="card">
          <h2>Add</h2>
          <form className="row" action={addLearning} style={{ marginTop: 0 }}>
            <select name="kind" defaultValue="course">
              <option value="course">Course</option>
              <option value="book">Book</option>
              <option value="skill">Skill</option>
            </select>
            <input name="title" placeholder="e.g. CS50, Atomic Habits, Python" required style={{ flex: "1 1 160px" }} />
            <input name="link" type="url" placeholder="Link (optional)" style={{ flex: "1 1 140px" }} />
            <label className="meta" style={{ display: "flex", alignItems: "center", gap: 6 }}>
              Next session
              <input name="next_session" type="date" />
            </label>
            <button>Add</button>
          </form>
        </section>
      )}
    </>
  );
}
