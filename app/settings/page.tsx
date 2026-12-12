import { createClient } from "@/lib/supabase/server";
import { addFeed, removeFeed, saveEmailSettings, sendTestEmails, syncNow } from "./actions";
import { Nav } from "../nav";
import { NewPasswordForm } from "../reset-password/form";
import { GmailConnect } from "./gmail-connect";
import { disconnectGmail } from "../inbox/actions";

export const dynamic = "force-dynamic";

function ago(iso: string | null) {
  if (!iso) return "never";
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return min < 1 ? "just now" : min < 60 ? `${min} min ago` : `${Math.round(min / 60)} h ago`;
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ test?: string }> }) {
  const { test } = await searchParams;
  const supabase = await createClient();
  const { data: feeds } = await supabase
    .from("calendar_feeds")
    .select("id,name,last_synced_at,last_error")
    .eq("kind", "ics")
    .order("created_at");
  const { count } = await supabase
    .from("meetings")
    .select("id", { count: "exact", head: true })
    .gte("starts_at", new Date().toISOString());
  const { data: profile } = await supabase
    .from("profiles")
    .select("email,display_name,digest_hour,digest_enabled,reminders_enabled,recap_enabled,recap_hour")
    .maybeSingle();
  const { data: gmail } = await supabase.from("inbox_tokens").select("created_at,last_used_at").maybeSingle();

  return (
    <>
      <Nav current="settings" />
      <h1>Settings</h1>

      <section className="card">
        <h2>Emails</h2>
        <form className="stack" action={saveEmailSettings}>
          <label>
            Your first name (for the good morning)
            <input name="display_name" defaultValue={profile?.display_name ?? ""} maxLength={40} style={{ maxWidth: 220 }} />
          </label>
          <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <input type="checkbox" name="digest_enabled" defaultChecked={profile?.digest_enabled ?? true} />
            Morning email with my day
          </label>
          <label>
            Send it at (UK time)
            <select name="digest_hour" defaultValue={String(profile?.digest_hour ?? 5)} style={{ maxWidth: 140 }}>
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>
              ))}
            </select>
          </label>
          <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <input type="checkbox" name="recap_enabled" defaultChecked={profile?.recap_enabled ?? true} />
            Evening recap: what I finished, what is still open, and tomorrow
          </label>
          <label>
            Send it at (UK time)
            <select name="recap_hour" defaultValue={String(profile?.recap_hour ?? 21)} style={{ maxWidth: 140 }}>
              {Array.from({ length: 12 }, (_, i) => i + 12).map((h) => (
                <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>
              ))}
            </select>
          </label>
          <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <input type="checkbox" name="reminders_enabled" defaultChecked={profile?.reminders_enabled ?? true} />
            Reminders: 15 min before meetings, 1 hour before job steps, and at a task&apos;s reminder time
          </label>
          <p className="meta" style={{ whiteSpace: "normal" }}>Emails go to {profile?.email ?? "your sign-in email"}.</p>
          <button>Save</button>
        </form>
        <form action={sendTestEmails} style={{ marginTop: 10 }}>
          <button className="link">Send me a test of the morning and evening emails now</button>
          {test === "sent" && <span className="meta"> · Sent. Check your inbox (and spam).</span>}
        </form>
      </section>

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
      <section className="card" id="gmail">
        <h2>Gmail</h2>
        <p className="meta" style={{ whiteSpace: "normal", marginBottom: 10 }}>
          A small script in your own Google account checks Gmail every 5 minutes. Meeting invites (Teams, Zoom, Google Meet) go
          into your calendar here with the join link and reminders. Bills, interviews and job emails go to your <a href="/inbox">Inbox</a>,
          where one tap adds them to Money, Tasks or Jobs. Nothing else is read, and no one else can see it.
        </p>
        {gmail && (
          <div className="row-between" style={{ marginBottom: 10 }}>
            <span>
              <strong style={{ color: gmail.last_used_at ? "#16a34a" : "#b54708" }}>{gmail.last_used_at ? "Connected" : "Waiting for the script"}</strong>
              <br />
              <span className="meta">{gmail.last_used_at ? `Last check ${ago(gmail.last_used_at)}` : "Paste the script and run setup (steps below)."}</span>
            </span>
            <form action={disconnectGmail}>
              <button className="link">Turn off</button>
            </form>
          </div>
        )}
        <GmailConnect connected={!!gmail} />
      </section>

      <section className="card">
        <h2>Put it on your phone</h2>
        <p style={{ margin: "0 0 6px" }}>
          <strong>iPhone:</strong> open this site in Safari, tap the Share button, then &quot;Add to Home Screen&quot;.
        </p>
        <p style={{ margin: 0 }}>
          <strong>Android:</strong> open it in Chrome, tap the ⋮ menu, then &quot;Install app&quot; or &quot;Add to Home screen&quot;.
        </p>
      </section>
      <section className="card">
        <h2>Password</h2>
        <p className="meta" style={{ marginBottom: 12 }}>Set or change the password you use to sign in. (If you only used email links so far, this adds a password.)</p>
        <NewPasswordForm after="" />
      </section>
    </>
  );
}
