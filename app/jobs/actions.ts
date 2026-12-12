"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { londonLocalToIso } from "@/lib/dates";

const STAGES = ["applied", "interview", "offer", "rejected", "withdrawn"];

function s(fd: FormData, k: string) {
  return String(fd.get(k) ?? "").trim();
}

function refresh() {
  revalidatePath("/jobs");
  revalidatePath("/");
}

export async function addJob(fd: FormData) {
  const company = s(fd, "company");
  const role = s(fd, "role");
  if (!company || !role) return;
  const supabase = await createClient();
  await supabase.from("job_applications").insert({
    company,
    role,
    applied_on: s(fd, "applied_on") || null,
    job_link: s(fd, "job_link") || null,
  });
  refresh();
}

export async function updateJob(fd: FormData) {
  const id = s(fd, "id");
  if (!id) return;
  const stage = s(fd, "stage");
  const supabase = await createClient();
  await supabase
    .from("job_applications")
    .update({
      company: s(fd, "company"),
      role: s(fd, "role"),
      stage: STAGES.includes(stage) ? stage : "applied",
      applied_on: s(fd, "applied_on") || null,
      next_step: s(fd, "next_step") || null,
      next_step_at: londonLocalToIso(s(fd, "next_step_at")),
      job_link: s(fd, "job_link") || null,
    })
    .eq("id", id);
  refresh();
  redirect("/jobs");
}

export async function deleteJob(fd: FormData) {
  const id = s(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("job_applications").delete().eq("id", id);
  refresh();
  redirect("/jobs");
}
