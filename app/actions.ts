"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

const AREAS = ["work", "money", "health", "job_search", "learning", "personal"] as const;

export async function addTask(formData: FormData) {
  const title = String(formData.get("title") ?? "").trim();
  if (!title) return;
  const area = String(formData.get("area") ?? "personal");
  const due = String(formData.get("due_date") ?? "") || null;
  const supabase = await createClient();
  await supabase.from("tasks").insert({
    title,
    area: (AREAS as readonly string[]).includes(area) ? area : "personal",
    due_date: due,
  });
  revalidatePath("/");
}

export async function completeTask(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const supabase = await createClient();
  await supabase
    .from("tasks")
    .update({ status: "done", done_at: new Date().toISOString() })
    .eq("id", id);
  revalidatePath("/");
}
