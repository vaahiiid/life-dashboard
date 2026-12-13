import { createClient } from "@/lib/supabase/server";
import { londonToday } from "@/lib/dates";
import { normaliseGifts, PERSON_COLS, type Person } from "@/lib/events";
import { BirthdayBoard } from "@/components/events/board";
import { Nav } from "../nav";

export const dynamic = "force-dynamic";

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ open?: string }> }) {
  const { open } = await searchParams;
  const db = await createClient();
  const { data } = await db.from("events").select(PERSON_COLS).order("month").order("day");
  const people = ((data ?? []) as unknown as Person[]).map((p) => ({ ...p, gifts: normaliseGifts(p.gifts), wished_years: p.wished_years ?? [] }));
  return (
    <>
      <Nav current="events" />
      <BirthdayBoard today={londonToday()} initial={people} openId={open} />
    </>
  );
}
