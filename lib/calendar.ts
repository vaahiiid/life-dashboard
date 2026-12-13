import ical, { type VEvent } from "node-ical";
import type { SupabaseClient } from "@supabase/supabase-js";

const WINDOW_PAST_DAYS = 1;
const WINDOW_FUTURE_DAYS = 120; // the calendar page shows about four months ahead
const STALE_MINUTES = 10;

const JOIN_LINK =
  /https:\/\/(?:[\w-]+\.)?(?:teams\.microsoft\.com|teams\.live\.com|zoom\.us|meet\.google\.com|[\w-]+\.webex\.com)\/[^\s<>"')\]]+/i;

function text(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "object" && "val" in (v as Record<string, unknown>)) {
    return String((v as { val: unknown }).val ?? "");
  }
  return String(v);
}

export function findJoinLink(...parts: unknown[]): string | null {
  for (const p of parts) {
    const m = text(p).match(JOIN_LINK);
    if (m) return m[0];
  }
  return null;
}

type Feed = { id: string; ics_url: string; last_synced_at: string | null };

/** Copies the next 30 days of events from each of the user's calendar feeds into `meetings`. */
export async function syncCalendars(
  supabase: SupabaseClient,
  userId: string,
  opts: { force?: boolean } = {},
) {
  const { data: feeds } = await supabase
    .from("calendar_feeds")
    .select("id,ics_url,last_synced_at")
    .eq("user_id", userId) // explicit, so the server-side reminder job never mixes users
    .eq("kind", "ics"); // invites that came by email have no link to fetch
  const staleBefore = Date.now() - STALE_MINUTES * 60_000;
  const due = ((feeds ?? []) as Feed[]).filter(
    (f) => opts.force || !f.last_synced_at || new Date(f.last_synced_at).getTime() < staleBefore,
  );
  await Promise.all(due.map((f) => syncFeed(supabase, userId, f)));
}

async function syncFeed(supabase: SupabaseClient, userId: string, feed: Feed) {
  const from = new Date(Date.now() - WINDOW_PAST_DAYS * 86_400_000);
  const to = new Date(Date.now() + WINDOW_FUTURE_DAYS * 86_400_000);
  try {
    const res = await fetch(feed.ics_url, { signal: AbortSignal.timeout(10_000), cache: "no-store" });
    if (!res.ok) throw new Error(`Calendar returned HTTP ${res.status}`);
    const parsed = ical.sync.parseICS(await res.text());

    const rows: Record<string, unknown>[] = [];
    for (const item of Object.values(parsed)) {
      if (!item || (item as { type?: string }).type !== "VEVENT") continue;
      const ev = item as VEvent;
      if (text((ev as { status?: unknown }).status).toUpperCase() === "CANCELLED") continue;
      const instances = ical.expandRecurringEvent(ev, { from, to, expandOngoing: true });
      for (const inst of instances) {
        const e = inst.event;
        if (inst.isFullDay) {
          // Date-only events: keep the calendar date (stored at midday UTC so it never slips a day).
          const s = new Date(inst.start).toISOString().slice(0, 10);
          const en = inst.end ? new Date(inst.end).toISOString().slice(0, 10) : s;
          rows.push({
            user_id: userId,
            feed_id: feed.id,
            source_uid: text(ev.uid) || text(inst.summary),
            title: text(inst.summary) || "(no title)",
            starts_at: `${s}T12:00:00.000Z`,
            ends_at: `${en > s ? en : s}T12:00:00.000Z`,
            location: text(e.location) || null,
            join_link: null,
            all_day: true,
          });
          continue;
        }
        rows.push({
          user_id: userId,
          feed_id: feed.id,
          source_uid: text(ev.uid) || text(inst.summary),
          title: text(inst.summary) || "(no title)",
          starts_at: new Date(inst.start).toISOString(),
          ends_at: inst.end ? new Date(inst.end).toISOString() : null,
          location: text(e.location) || null,
          join_link: findJoinLink(e.location, (e as { url?: unknown }).url, e.description),
          all_day: false,
        });
      }
    }

    // Keep any job-application links the user made on meetings we are about to replace.
    const { data: linked } = await supabase
      .from("meetings")
      .select("source_uid,starts_at,job_application_id")
      .eq("feed_id", feed.id)
      .not("job_application_id", "is", null);
    const links = new Map(
      (linked ?? []).map((m) => [`${m.source_uid}|${new Date(m.starts_at).toISOString()}`, m.job_application_id]),
    );
    for (const r of rows) {
      const key = `${r.source_uid}|${r.starts_at}`;
      if (links.has(key)) r.job_application_id = links.get(key);
    }

    // Replace the window: removes cancelled or moved events cleanly.
    await supabase
      .from("meetings")
      .delete()
      .eq("feed_id", feed.id)
      .gte("starts_at", from.toISOString());
    if (rows.length) {
      await supabase.from("meetings").upsert(rows, { onConflict: "feed_id,source_uid,starts_at" });
      // A meeting that also came in by email is now on the real calendar: drop the email copy.
      const { data: emailFeeds } = await supabase.from("calendar_feeds").select("id").eq("user_id", userId).eq("kind", "email");
      if (emailFeeds?.length) {
        const uids = new Set(rows.map((r) => String(r.source_uid)));
        const { data: copies } = await supabase.from("meetings").select("id,source_uid").in("feed_id", emailFeeds.map((f) => f.id));
        const dupes = (copies ?? []).filter((c) => uids.has(c.source_uid)).map((c) => c.id);
        if (dupes.length) await supabase.from("meetings").delete().in("id", dupes);
      }
    }
    await supabase
      .from("calendar_feeds")
      .update({ last_synced_at: new Date().toISOString(), last_error: null })
      .eq("id", feed.id);
  } catch (err) {
    await supabase
      .from("calendar_feeds")
      .update({ last_synced_at: new Date().toISOString(), last_error: String((err as Error).message ?? err) })
      .eq("id", feed.id);
  }
}
