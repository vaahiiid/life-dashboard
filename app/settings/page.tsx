import { createClient } from "@/lib/supabase/server";
import { addFeed, removeFeed, syncNow } from "./actions";
import { Nav } from "../nav";

export const dynamic = "force-dynamic";

function ago(iso: string | null) {
  if (!iso) return "never";
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return min < 1 ? "just now" : min < 60 ? `${min} min ago` : `${Math.round(min / 60)} h ago`;
}

export default async function SettingsPage() {
  const supabase = await createClient();
  const { data: feeds } = await supabase
    .from("calendar_feeds")
    .select("id,name,last_synced_at,last_error")
    .order("created_at");
  const { count } = await supabase
    .from("meetings")
    .select("id", { count: "exact", head: true })
    .gte("starts_at", new Date().toISOString());

  return (
    <>
      <Nav current="settings" />
      <h1>Settings</h1>

      <section className="card">
        <h2>Calendars</h2>
        {(feeds ?? []).length === 0 ? (
          <p className="empty">No calendar connected yet.</p>
        ) : (
          <ul className="items">
            {feeds!.map((f) => (
              <li key={f.id}>
                <span className="grow">
                  {f.name}
                  <br />
                  <span className="meta">
                    Synced {ago(f.last_synced_at)}
                    {f.last_error ? ` · Problem: ${f.last_error}` : ""}
                  </span>
                </span>
                <form action={removeFeed}>
                  <input type="hidden" name="id" value={f.id} />
                  <button className="link">Remove</button>
                </form>
              </li>
            ))}
          </ul>
        )}
        {(feeds ?? []).length > 0 && (
          <div className="row-between" style={{ marginTop: 10 }}>
            <span className="meta">{count ?? 0} upcoming meetings in the next 30 days</span>
            <form action={syncNow}>
              <button className="link">Sync now</button>
            </form>
          </div>
        )}

        <form className="stack" action={addFeed} style={{ marginTop: 14 }}>
          <label>
            Name
            <input name="name" placeholder="Google Calendar" />
          </label>
          <label>
            Secret iCal address
            <input name="ics_url" type="url" required placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" />
          </label>
          <p className="meta" style={{ whiteSpace: "normal" }}>
            Google Calendar: Settings → your calendar → Integrate calendar → “Secret address in iCal format”. Treat it
            like a password; only you can see it here.
          </p>
          <button>Connect calendar</button>
        </form>
      </section>
    </>
  );
}
