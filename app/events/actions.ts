"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { str } from "@/lib/form";

function refresh() {
  revalidatePath("/events");
  revalidatePath("/");
}

function fields(fd: FormData) {
  const n = (k: string) => Math.round(Number(str(fd, k)));
  const month = n("month");
  const day = n("day");
  const yearRaw = n("year");
  const year = yearRaw >= 1900 && yearRaw <= 2100 ? yearRaw : null;
  const repeats = str(fd, "repeats") === "once" && year ? "once" : "yearly";
  const kind = ["birthday", "anniversary", "other"].includes(str(fd, "kind")) ? str(fd, "kind") : "other";
  const remind = n("remind_days");
  return {
    title: str(fd, "title").slice(0, 100),
    kind,
    month: month >= 1 && month <= 12 ? month : 1,
    day: day >= 1 && day <= 31 ? day : 1,
    year,
    repeats,
    remind_days: remind >= 0 && remind <= 60 ? remind : 7,
    notes: str(fd, "notes").slice(0, 1000) || null,
  };
}

export async function addEvent(fd: FormData) {
  const f = fields(fd);
  if (!f.title) return;
  const supabase = await createClient();
  await supabase.from("events").insert(f);
  refresh();
}

export async function updateEvent(fd: FormData) {
  const id = str(fd, "id");
  const f = fields(fd);
  if (!id || !f.title) return;
  const supabase = await createClient();
  await supabase.from("events").update(f).eq("id", id);
  refresh();
  redirect("/events");
}

export async function deleteEvent(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("events").delete().eq("id", id);
  refresh();
  redirect("/events");
}
