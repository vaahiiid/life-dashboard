import Link from "next/link";
import { Briefcase, CheckSquare, ExternalLink, Receipt, X } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatShortDate, formatTime, gbp, londonToday } from "@/lib/dates";
import { addAsBill, addAsJob, addAsTask, dismissAll, setStatus } from "./actions";
import { Nav } from "../nav";

export const dynamic = "force-dynamic";

type Item = {
  id: string;
  from_addr: string | null;
  subject: string;
  received_at: string | null;
  snippet: string | null;
  guess: "meeting" | "bill" | "job" | "other";
  amount: number | null;
  due_date: string | null;
  link: string | null;
  status: string;
};

const LABEL = { bill: "💷 Bill", job: "💼 Job", meeting: "📅 Meeting", other: "✉️ Email" } as const;

function sender(from: string | null) {
  if (!from) return "";
  const name = from.replace(/<.*>/, "").replace(/"/g, "").trim();
  return name || from;
}

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const old = show === "done";
  const supabase = await createClient();
  const [{ data }, { data: gmail }, { data: invites }] = await Promise.all([
    supabase
      .from("inbox_items")
      .select("id,from_addr,subject,received_at,snippet,guess,amount,due_date,link,status")
      .in("status", old ? ["done", "dismissed"] : ["new"])
      .order("received_at", { ascending: false })
      .limit(100),
    supabase.from("inbox_tokens").select("last_used_at").maybeSingle(),
    supabase
      .from("meetings")
      .select("id,title,starts_at,join_link,calendar_feeds!inner(kind)")
      .eq("calendar_feeds.kind", "email")
      .gte("starts_at", new Date().toISOString())
      .order("starts_at")
      .limit(10),
  ]);
  const items = (data ?? []) as Item[];

  return (
    <>
      <Nav current="inbox" />
      <div className="row-between" style={{ alignItems: "baseline" }}>
        <h1>Inbox</h1>
        <span className="meta" style={{ display: "flex", gap: 14, alignItems: "baseline" }}>
          {!old && items.length > 1 && (
            <form action={dismissAll} style={{ margin: 0 }}>
              <button className="link">Dismiss all</button>
            </form>
          )}
          {old ? <Link href="/inbox">New</Link> : <Link href="/inbox?show=done">Done and dismissed</Link>}
        </span>
      </div>

      {!gmail && (
        <section className="card">
          <p style={{ marginBottom: 8 }}>Connect Gmail to see your bills, interviews and invites here.</p>
          <Link href="/settings#gmail">Set it up in Settings (about 3 minutes) →</Link>
        </section>
      )}

      {!old && (invites ?? []).length > 0 && (
        <section className="card">
          <h2>Invites from email, added to your calendar</h2>
          <ul className="items">
            {(invites ?? []).map((m) => (
              <li key={m.id}>
                <span className="title grow">
                  {m.title}
                  <br />
                  <span className="meta">{formatShortDate(londonToday(new Date(m.starts_at)))} · {formatTime(m.starts_at)}</span>
                </span>
                {m.join_link && <a href={m.join_link} target="_blank" rel="noreferrer" className="chip">Join link</a>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {items.length === 0 ? (
        gmail && <section className="card"><p className="empty">{old ? "Nothing here yet." : "All clear. New bills and job emails will show up here. Archive an email in Gmail and it disappears from here too."}</p></section>
      ) : (
        <div style={{ display: "grid", gap: 12, gridTemplateColumns: "minmax(0, 1fr)" }}>
          {items.map((i) => (
            <section key={i.id} className="card" style={{ margin: 0, minWidth: 0, overflow: "hidden" }}>
              <div className="row-between" style={{ alignItems: "flex-start", gap: 8 }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <span className="meta" style={{ whiteSpace: "normal" }}>{LABEL[i.guess]} · {sender(i.from_addr)}{i.received_at ? ` · ${formatShortDate(londonToday(new Date(i.received_at)))}` : ""}</span>
                  <h3 style={{ margin: "2px 0 4px", fontSize: "1rem", fontWeight: 600, overflowWrap: "anywhere" }}>{i.subject}</h3>
                  {i.snippet && <p className="meta" style={{ whiteSpace: "normal", overflowWrap: "anywhere", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{i.snippet}</p>}
                  {(i.amount || i.due_date) && (
                    <p style={{ marginTop: 4, fontWeight: 600 }}>
                      {i.amount ? gbp(i.amount) : ""}{i.amount && i.due_date ? " · " : ""}{i.due_date ? `due ${formatShortDate(i.due_date)}` : ""}
                    </p>
                  )}
                </div>
                {i.link && (
                  <a href={i.link} target="_blank" rel="noreferrer" aria-label="Open link from the email" className="chip" style={{ flex: "none" }}>
                    <ExternalLink className="size-4" />
                  </a>
                )}
              </div>

              {!old ? (
                <div className="row" style={{ gap: 6, marginTop: 10, flexWrap: "wrap", alignItems: "center" }}>
                  {i.guess === "bill" ? (
                    <form action={addAsBill} className="row" style={{ gap: 6, margin: 0 }}>
                      <input type="hidden" name="id" value={i.id} />
                      <input name="amount" inputMode="decimal" placeholder="£" defaultValue={i.amount ?? ""} required style={{ width: 90 }} />
                      <button><Receipt className="size-4" /> Add bill</button>
                    </form>
                  ) : i.guess === "job" ? (
                    <form action={addAsJob} style={{ margin: 0 }}>
                      <input type="hidden" name="id" value={i.id} />
                      <button><Briefcase className="size-4" /> Add to job search</button>
                    </form>
                  ) : null}
                  <form action={addAsTask} style={{ margin: 0 }}>
                    <input type="hidden" name="id" value={i.id} />
                    <button className="chip"><CheckSquare className="size-4" /> Make a task</button>
                  </form>
                  <form action={setStatus} style={{ margin: 0 }}>
                    <input type="hidden" name="id" value={i.id} />
                    <input type="hidden" name="status" value="dismissed" />
                    <button className="chip"><X className="size-4" /> Dismiss</button>
                  </form>
                </div>
              ) : (
                <form action={setStatus} style={{ marginTop: 8 }}>
                  <input type="hidden" name="id" value={i.id} />
                  <input type="hidden" name="status" value="new" />
                  <button className="link">Move back to new</button>
                </form>
              )}
            </section>
          ))}
        </div>
      )}
    </>
  );
}
