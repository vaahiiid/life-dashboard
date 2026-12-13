import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { addDays, londonToday } from "@/lib/dates";
import { loadAgenda } from "@/lib/agenda";
import { syncCalendars } from "@/lib/calendar";
import { CalendarView, type View } from "@/components/calendar/calendar";
import { Nav } from "../nav";

export const dynamic = "force-dynamic";

const mondayOf = (d: string) => addDays(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7));

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ d?: string; v?: string }> }) {
  const sp = await searchParams;
  const today = londonToday();
  const day = sp.d && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : today;
  const view: View = sp.v === "week" || sp.v === "month" ? sp.v : "agenda";
  const from = view === "month" ? mondayOf(`${day.slice(0, 7)}-01`) : mondayOf(day);
  const to = view === "month" ? addDays(from, 41) : view === "week" ? addDays(from, 6) : addDays(day, 21);

  const db = await createClient();
  const { data: auth } = await db.auth.getClaims();
  const userId = auth?.claims?.sub;
  // Keep Google Calendar fresh (at most every 10 minutes); runs after the page is sent.
  if (userId) after(() => syncCalendars(db, userId));
  const [items, { data: feeds }] = await Promise.all([
    loadAgenda(db, from, to),
    db.from("calendar_feeds").select("last_synced_at").eq("kind", "ics"),
  ]);
  const synced = (feeds ?? []).map((f) => f.last_synced_at).filter(Boolean).sort().pop() ?? null;

  return (
    <>
      <Nav current="calendar" />
      <CalendarView today={today} day={day} view={view} items={items} syncedAt={synced} hasFeeds={(feeds ?? []).length > 0} />
    </>
  );
}
