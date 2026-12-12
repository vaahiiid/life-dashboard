import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatDay, londonToday } from "@/lib/dates";
import { KIND_EMOJI, loadUpcoming, MONTHS, whenText, yearsText } from "@/lib/events";
import { addEvent } from "./actions";
import { EventFields } from "./event-fields";
import { Nav } from "../nav";

export default async function EventsPage() {
  const today = londonToday();
  const supabase = await createClient();
  const { all, upcoming } = await loadUpcoming(supabase, today);
  const past = all.filter((e) => !upcoming.some((u) => u.id === e.id));
  const soon = upcoming.filter((u) => u.daysUntil <= 30);
  const later = upcoming.filter((u) => u.daysUntil > 30);

  const row = (u: (typeof upcoming)[number]) => (
    <li key={u.id}>
      <span className="text-2xl" aria-hidden>{KIND_EMOJI[u.kind]}</span>
      <Link href={`/events/${u.id}`} className="title grow">
        {u.title}
        <br />
        <span className="meta">{formatDay(u.date)}{yearsText(u) ? ` · ${yearsText(u)}` : ""}{u.notes ? ` · ${u.notes.slice(0, 60)}` : ""}</span>
      </Link>
      <span className={`event-chip ${u.daysUntil === 0 ? "today" : u.daysUntil <= u.remind_days ? "soon" : ""}`}>{whenText(u)}</span>
    </li>
  );

  return (
    <>
      <Nav current="events" />
      <h1>Birthdays and events</h1>

      {soon.length > 0 && soon[0].daysUntil === 0 && (
        <section className="card event-hero">
          <p style={{ fontSize: "2.2rem", margin: 0 }} aria-hidden>🎉</p>
          <h2 style={{ margin: "4px 0" }}>Today: {soon.filter((u) => u.daysUntil === 0).map((u) => `${u.title}${yearsText(u) ? ` (${yearsText(u)})` : ""}`).join(", ")}</h2>
          <p className="meta" style={{ whiteSpace: "normal" }}>Don't forget to send a message or call.</p>
        </section>
      )}

      <section className="card">
        <h2>Next 30 days</h2>
        {soon.length ? <ul className="items">{soon.map(row)}</ul> : <p className="meta">Nothing in the next 30 days.</p>}
      </section>

      {later.length > 0 && (
        <section className="card">
          <h2>Later this year and next</h2>
          <ul className="items">{later.map(row)}</ul>
        </section>
      )}

      <section className="card">
        <h2>Add a birthday or event</h2>
        <form action={addEvent} className="grid gap-3">
          <EventFields />
          <button>Add</button>
        </form>
      </section>

      {past.length > 0 && (
        <section className="card">
          <h2>Past one-off events</h2>
          <ul className="items">
            {past.map((e) => (
              <li key={e.id}><Link href={`/events/${e.id}`} className="title grow">{e.title}<br /><span className="meta">{e.day} {MONTHS[e.month - 1]} {e.year}</span></Link></li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
