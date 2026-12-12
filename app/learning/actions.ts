"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { date, pct, str, uuidOrNull } from "@/lib/form";

const KINDS = ["course", "book", "skill"];

function refresh() {
  revalidatePath("/learning");
  revalidatePath("/");
}

function link(fd: FormData) {
  const v = str(fd, "link");
  return /^https?:\/\/\S+$/i.test(v) ? v : null;
}

export async function addLearning(fd: FormData) {
  const title = str(fd, "title");
  if (!title) return;
  const kind = str(fd, "kind");
  const supabase = await createClient();
  await supabase.from("learning_items").insert({
    title,
    kind: KINDS.includes(kind) ? kind : "course",
    link: link(fd),
    next_session: date(fd, "next_session"),
  });
  refresh();
}

export async function updateLearning(fd: FormData) {
  const id = str(fd, "id");
  const title = str(fd, "title");
  if (!id || !title) return;
  const kind = str(fd, "kind");
  const done = str(fd, "done") === "on";
  const supabase = await createClient();
  await supabase
    .from("learning_items")
    .update({
      title,
      kind: KINDS.includes(kind) ? kind : "course",
      link: link(fd),
      next_session: date(fd, "next_session"),
      progress_pct: done ? 100 : pct(fd, "progress_pct"),
      done,
      notes: str(fd, "notes") || null,
      goal_id: uuidOrNull(fd, "goal_id"),
    })
    .eq("id", id);
  refresh();
  redirect("/learning");
}

/** Quick +/- progress buttons on the list. */
export async function nudgeLearning(fd: FormData) {
  const id = str(fd, "id");
  const step = Number(str(fd, "step"));
  if (!id || !Number.isFinite(step)) return;
  const supabase = await createClient();
  const { data: cur } = await supabase.from("learning_items").select("progress_pct").eq("id", id).maybeSingle();
  if (!cur) return;
  const p = Math.min(100, Math.max(0, cur.progress_pct + step));
  await supabase.from("learning_items").update({ progress_pct: p, done: p === 100 }).eq("id", id);
  refresh();
}

export async function deleteLearning(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("learning_items").delete().eq("id", id);
  refresh();
  redirect("/learning");
}
