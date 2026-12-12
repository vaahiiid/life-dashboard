"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { appsScript, hashToken, newInboxToken } from "@/lib/inbox";
import { addDays, londonToday } from "@/lib/dates";
import { str } from "@/lib/form";

function refresh() {
  revalidatePath("/inbox");
  revalidatePath("/settings");
  revalidatePath("/");
}

/** Makes a new secret key (any old one stops working) and returns the ready script. Shown once. */
export async function makeGmailScript(): Promise<{ script: string } | { error: string }> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return { error: "Please sign in again." };
  const token = newInboxToken();
  const { error } = await supabase
    .from("inbox_tokens")
    .upsert({ user_id: userId, token_hash: hashToken(token), created_at: new Date().toISOString(), last_used_at: null }, { onConflict: "user_id" });
  if (error) return { error: error.message };
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  refresh();
  return { script: appsScript(`${proto}://${host}`, token) };
}

export async function disconnectGmail() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return;
  await supabase.from("inbox_tokens").delete().eq("user_id", userId);
  refresh();
}

async function item(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("inbox_items").select("*").eq("id", id).maybeSingle();
  return { supabase, data };
}

/** Bill email -> an unpaid bill on Money. */
export async function addAsBill(fd: FormData) {
  const { supabase, data } = await item(str(fd, "id"));
  if (!data) return;
  const amount = Number(str(fd, "amount").replace(/[£,\s]/g, ""));
  await supabase.from("money_items").insert({
    name: str(fd, "name").slice(0, 120) || data.subject.slice(0, 120),
    kind: "bill",
    amount_gbp: Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : 0,
    due_date: data.due_date ?? addDays(londonToday(), 7),
    repeats: "none",
    notes: `From email: ${data.subject}${data.from_addr ? ` (${data.from_addr})` : ""}`,
  });
  await supabase.from("inbox_items").update({ status: "done" }).eq("id", data.id);
  revalidatePath("/money");
  refresh();
}

/** Any email -> a task for tomorrow (or the due date). */
export async function addAsTask(fd: FormData) {
  const { supabase, data } = await item(str(fd, "id"));
  if (!data) return;
  await supabase.from("tasks").insert({
    title: data.subject.slice(0, 200),
    area: data.guess === "job" ? "job_search" : data.guess === "bill" ? "money" : "work",
    due_date: data.due_date ?? addDays(londonToday(), 1),
    notes: [data.from_addr && `From: ${data.from_addr}`, data.link].filter(Boolean).join("\n") || null,
  });
  await supabase.from("inbox_items").update({ status: "done" }).eq("id", data.id);
  revalidatePath("/tasks");
  refresh();
}

/** Job email -> a job search entry. */
export async function addAsJob(fd: FormData) {
  const { supabase, data } = await item(str(fd, "id"));
  if (!data) return;
  const company = str(fd, "company").slice(0, 120) || (data.from_addr ?? "").replace(/<.*>/, "").replace(/"/g, "").trim().slice(0, 120) || "Company";
  await supabase.from("job_applications").insert({
    company,
    role: str(fd, "role").slice(0, 120) || data.subject.slice(0, 120),
    stage: /interview|assessment/i.test(data.subject) ? "interview" : "applied",
    applied_on: londonToday(),
    next_step: data.subject.slice(0, 200),
    job_link: data.link,
  });
  await supabase.from("inbox_items").update({ status: "done" }).eq("id", data.id);
  revalidatePath("/jobs");
  refresh();
}

export async function setStatus(fd: FormData) {
  const id = str(fd, "id");
  const status = str(fd, "status");
  if (!id || !["new", "done", "dismissed"].includes(status)) return;
  const supabase = await createClient();
  await supabase.from("inbox_items").update({ status }).eq("id", id);
  refresh();
}

/** Clears everything still waiting in the Inbox in one go. */
export async function dismissAll() {
  const supabase = await createClient();
  await supabase.from("inbox_items").update({ status: "dismissed" }).eq("status", "new");
  refresh();
}
