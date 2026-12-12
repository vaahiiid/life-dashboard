"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { buildMorning, buildRecap, type Profile } from "@/lib/emails";
import { sendEmail } from "@/lib/email";
import { createClient } from "@/lib/supabase/server";
import { syncCalendars } from "@/lib/calendar";

export async function addFeed(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim() || "Calendar";
  const url = String(formData.get("ics_url") ?? "").trim().replace(/^webcal:\/\//i, "https://");
  if (!/^https:\/\/\S+$/i.test(url)) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  const { data: existing } = await supabase.from("calendar_feeds").select("id").eq("ics_url", url).limit(1);
  if (!existing?.length) await supabase.from("calendar_feeds").insert({ name, ics_url: url });
  await syncCalendars(supabase, user.id, { force: true });
  revalidatePath("/settings");
  revalidatePath("/");
}

export async function removeFeed(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("calendar_feeds").delete().eq("id", id);
  revalidatePath("/settings");
  revalidatePath("/");
}

export async function syncNow() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  await syncCalendars(supabase, user.id, { force: true });
  revalidatePath("/settings");
  revalidatePath("/");
}

export async function saveEmailSettings(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  const hour = Number(formData.get("digest_hour"));
  const recapHour = Number(formData.get("recap_hour"));
  await supabase
    .from("profiles")
    .update({
      display_name: String(formData.get("display_name") ?? "").trim().slice(0, 40) || null,
      digest_enabled: formData.get("digest_enabled") === "on",
      reminders_enabled: formData.get("reminders_enabled") === "on",
      recap_enabled: formData.get("recap_enabled") === "on",
      ...(Number.isInteger(recapHour) && recapHour >= 12 && recapHour <= 23 ? { recap_hour: recapHour } : {}),
      ...(Number.isInteger(hour) && hour >= 0 && hour <= 23 ? { digest_hour: hour } : {}),
    })
    .eq("id", user.id);
  revalidatePath("/settings");
}

/** Sends the signed-in user a preview of the morning email and the evening recap, right now. */
export async function sendTestEmails() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return;
  const { data: p } = await supabase
    .from("profiles")
    .select("id,email,display_name,digest_hour,digest_enabled,reminders_enabled,recap_enabled,recap_hour")
    .eq("id", user.id)
    .maybeSingle();
  if (!p) return;
  const now = new Date();
  const profile = { ...p, email: user.email } as Profile;
  for (const { subject, html } of [await buildMorning(supabase, profile, now), await buildRecap(supabase, profile, now)]) {
    await sendEmail(user.email, `[Test] ${subject}`, html);
  }
  redirect("/settings?test=sent");
}
