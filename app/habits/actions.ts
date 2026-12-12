"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { str } from "@/lib/form";

function refresh() {
  revalidatePath("/habits");
  revalidatePath("/");
}

function weekdays(fd: FormData) {
  const days = fd.getAll("weekdays").map(Number).filter((d) => d >= 1 && d <= 7);
  return days.length ? [...new Set(days)].sort() : [1, 2, 3, 4, 5, 6, 7];
}

function link(fd: FormData) {
  const v = str(fd, "link");
  return /^https?:\/\/\S+$/i.test(v) ? v : null;
}

function minutes(fd: FormData) {
  const n = Number(str(fd, "minutes"));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

export async function addHabit(fd: FormData) {
  const title = str(fd, "title");
  if (!title) return;
  const supabase = await createClient();
  await supabase.from("habits").insert({ title, link: link(fd), weekdays: weekdays(fd), minutes: minutes(fd) });
  refresh();
}

export async function updateHabit(fd: FormData) {
  const id = str(fd, "id");
  const title = str(fd, "title");
  if (!id || !title) return;
  const supabase = await createClient();
  await supabase
    .from("habits")
    .update({
      title,
      link: link(fd),
      weekdays: weekdays(fd),
      minutes: minutes(fd),
      notes: str(fd, "notes") || null,
      archived: str(fd, "archived") === "on",
    })
    .eq("id", id);
  refresh();
  redirect("/habits");
}

/** Tick or untick a habit for one day. */
export async function toggleHabit(fd: FormData) {
  const id = str(fd, "id");
  const day = str(fd, "day");
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
  const supabase = await createClient();
  if (str(fd, "done") === "true") {
    await supabase.from("habit_checks").upsert({ habit_id: id, day }, { onConflict: "habit_id,day", ignoreDuplicates: true });
  } else {
    await supabase.from("habit_checks").delete().match({ habit_id: id, day });
  }
  refresh();
}

export async function deleteHabit(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("habits").delete().eq("id", id);
  refresh();
  redirect("/habits");
}
