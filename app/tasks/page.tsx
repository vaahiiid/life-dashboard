import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { AREAS, AREA_LABELS, isArea } from "@/lib/areas";
import { addDays, formatShortDate, londonToday } from "@/lib/dates";
import { addTask, completeTask, reopenTask } from "../actions";
import { Nav } from "../nav";

export const dynamic = "force-dynamic";

type Task = {
  id: string;
  title: string;
  area: string;
  priority: number;
  due_date: string | null;
  status: string;
};

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ area?: string; show?: string }>;
}) {
  const { area, show } = await searchParams;
  const supabase = await createClient();
  const today = londonToday();
  const weekEnd = addDays(today, 7);

  let query = supabase
    .from("tasks")
    .select("id,title,area,priority,due_date,status")
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("priority");
  query = show === "done" ? query.eq("status", "done").limit(50) : query.neq("status", "done");
  if (area && isArea(area)) query = query.eq("area", area);
  const { data } = await query;
  const tasks = (data ?? []) as Task[];

  const groups: [string, Task[]][] =
    show === "done"
      ? [["Done recently", tasks]]
      : [
          ["Overdue", tasks.filter((t) => t.due_date && t.due_date < today)],
          ["Today", tasks.filter((t) => t.due_date === today)],
          ["Next 7 days", tasks.filter((t) => t.due_date && t.due_date > today && t.due_date <= weekEnd)],
          ["Later", tasks.filter((t) => t.due_date && t.due_date > weekEnd)],
          ["No date", tasks.filter((t) => !t.due_date)],
        ];

  const link = (a?: string, s?: string) => {
    const p = new URLSearchParams();
    if (a) p.set("area", a);
    if (s) p.set("show", s);
    const q = p.toString();
    return q ? `/tasks?${q}` : "/tasks";
  };

  return (
    <>
      <Nav current="tasks" />
      <h1>Tasks</h1>

      <div className="filters">
        <Link href={link(undefined, show)} className={`chip ${!area ? "on" : ""}`}>All</Link>
        {AREAS.map((a) => (
          <Link key={a} href={link(a, show)} className={`chip ${area === a ? "on" : ""}`}>
            {AREA_LABELS[a]}
          </Link>
        ))}
        <Link
          href={link(area, show === "done" ? undefined : "done")}
          className={`chip ${show === "done" ? "on" : ""}`}
        >
          Done
        </Link>
      </div>

      {show !== "done" && (
        <section className="card">
          <form className="row" action={addTask} style={{ marginTop: 0 }}>
            <input name="title" placeholder="New task" required />
            <select name="area" defaultValue={area && isArea(area) ? area : "personal"}>
              {AREAS.map((a) => (
                <option key={a} value={a}>{AREA_LABELS[a]}</option>
              ))}
            </select>
            <select name="priority" defaultValue="2" aria-label="Priority">
              <option value="1">High</option>
              <option value="2">Normal</option>
              <option value="3">Low</option>
            </select>
            <input type="date" name="due_date" aria-label="Due date" />
            <button>Add</button>
          </form>
        </section>
      )}

      {groups
        .filter(([, list]) => list.length > 0)
        .map(([name, list]) => (
          <section className="card" key={name}>
            <h2>
              {name} ({list.length})
            </h2>
            <ul className="items">
              {list.map((t) => (
                <li key={t.id}>
                  <form action={t.status === "done" ? reopenTask : completeTask}>
                    <input type="hidden" name="id" value={t.id} />
                    <button className="tick" aria-label={t.status === "done" ? "Reopen" : "Mark done"}>
                      {t.status === "done" ? "↺" : "✓"}
                    </button>
                  </form>
                  <Link href={`/tasks/${t.id}`} className="title grow">
                    {t.priority === 1 && <span className="p1">! </span>}
                    {t.title}
                  </Link>
                  {t.due_date && <span className="meta">{formatShortDate(t.due_date)}</span>}
                  <span className="meta">{AREA_LABELS[t.area as keyof typeof AREA_LABELS]}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}

      {tasks.length === 0 && (
        <p className="empty">{show === "done" ? "Nothing done yet." : "No open tasks. Add one above."}</p>
      )}
    </>
  );
}
