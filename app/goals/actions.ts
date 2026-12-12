"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isArea } from "@/lib/areas";
import { pct, str } from "@/lib/form";

function refresh() {
  revalidatePath("/goals");
  revalidatePath("/");
}

function fields(fd: FormData) {
  const area = str(fd, "area");
  return {
    title: str(fd, "title"),
    area: isArea(area) ? area : "personal",
    quarter: str(fd, "quarter") || null,
    target: str(fd, "target") || null,
  };
}

export async function addGoal(fd: FormData) {
  const f = fields(fd);
  if (!f.title) return;
  const supabase = await createClient();
  await supabase.from("goals").insert(f);
  refresh();
}

export async function updateGoal(fd: FormData) {
  const id = str(fd, "id");
  const f = fields(fd);
  if (!id || !f.title) return;
  const done = str(fd, "done") === "on";
  const supabase = await createClient();
  const { data: cur } = await supabase.from("goals").select("done_at").eq("id", id).maybeSingle();
  await supabase
    .from("goals")
    .update({
      ...f,
      progress_pct: done ? 100 : pct(fd, "progress_pct"),
      notes: str(fd, "notes") || null,
      done_at: done ? (cur?.done_at ?? new Date().toISOString()) : null,
    })
    .eq("id", id);
  refresh();
  redirect("/goals");
}

export async function setGoalProgress(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const p = pct(fd, "progress_pct");
  const supabase = await createClient();
  await supabase
    .from("goals")
    .update({ progress_pct: p, done_at: p === 100 ? new Date().toISOString() : null })
    .eq("id", id);
  refresh();
}

export async function deleteGoal(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("goals").delete().eq("id", id);
  refresh();
  redirect("/goals");
}
