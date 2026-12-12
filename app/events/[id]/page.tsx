import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import type { EventRow } from "@/lib/events";
import { deleteEvent, updateEvent } from "../actions";
import { EventFields } from "../event-fields";
import { Nav } from "../../nav";

export default async function EditEvent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("events").select("id,title,kind,month,day,year,repeats,remind_days,notes").eq("id", id).maybeSingle();
  if (!data) notFound();
  const e = data as EventRow;
  return (
    <>
      <Nav current="events" />
      <Link href="/events" className="inline-flex items-center gap-1 text-sm font-medium"><ArrowLeft className="size-4" /> Birthdays and events</Link>
      <h1 style={{ marginTop: 8 }}>Edit</h1>
      <section className="card">
        <form action={updateEvent} className="grid gap-3">
          <input type="hidden" name="id" value={e.id} />
          <EventFields e={e} />
          <button>Save</button>
        </form>
        <form action={deleteEvent} style={{ marginTop: 12 }}>
          <input type="hidden" name="id" value={e.id} />
          <button className="danger">Delete</button>
        </form>
      </section>
    </>
  );
}
