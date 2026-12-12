"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isArea } from "@/lib/areas";
import { londonLocalToIso } from "@/lib/dates";

function str(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function refresh() {
  revalidatePath("/");
  revalidatePath("/tasks");
}

export async function addTask(formData: FormData) {
  const title = str(formData, "title");
  if (!title) return;
  const area = str(formData, "area");
  const priority = Number(str(formData, "priority") || 2);
  const supabase = await createClient();
  await supabase.from("tasks").insert({
    title,
    area: isArea(area) ? area : "personal",
    due_date: str(formData, "due_date") || null,
    priority: [1, 2, 3].includes(priority) ? priority : 2,
  });
  refresh();
}

export async function updateTask(formData: FormData) {
  const id = str(formData, "id");
  const title = str(formData, "title");
  if (!id || !title) return;
  const area = str(formData, "area");
  const priority = Number(str(formData, "priority") || 2);
  const status = str(formData, "status");
  const supabase = await createClient();
  await supabase
    .from("tasks")
    .update({
      title,
      area: isArea(area) ? area : "personal",
      priority: [1, 2, 3].includes(priority) ? priority : 2,
      status: ["todo", "doing", "done"].includes(status) ? status : "todo",
      done_at: status === "done" ? new Date().toISOString() : null,
      due_date: str(formData, "due_date") || null,
      remind_at: londonLocalToIso(str(formData, "remind_at")),
      notes: str(formData, "notes") || null,
      goal_id: /^[0-9a-f-]{36}$/i.test(str(formData, "goal_id")) ? str(formData, "goal_id") : null,
    })
    .eq("id", id);
  refresh();
  redirect("/tasks");
}

export async function completeTask(formData: FormData) {
  const id = str(formData, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase
    .from("tasks")
    .update({ status: "done", done_at: new Date().toISOString() })
    .eq("id", id);
  refresh();
}

export async function reopenTask(formData: FormData) {
  const id = str(formData, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("tasks").update({ status: "todo", done_at: null }).eq("id", id);
  refresh();
}

export async function deleteTask(formData: FormData) {
  const id = str(formData, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("tasks").delete().eq("id", id);
  refresh();
  redirect("/tasks");
}
