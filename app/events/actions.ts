"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

function refresh() {
  revalidatePath("/events");
  revalidatePath("/");
}

// ---------- Birthdays v2 (called from the client) ----------

const UUID = /^[0-9a-f-]{36}$/i;

export type PersonInput = {
  id?: string; title: string; kind: string; month: number; day: number; year: number | null; repeats: string; remind_days: number; notes: string | null;
  relation: string | null; emoji: string | null; color: string | null; phone: string | null; message: string | null;
};

export async function savePerson(p: PersonInput) {
  const title = String(p.title ?? "").trim().slice(0, 100);
  const month = Math.round(Number(p.month));
  const day = Math.round(Number(p.day));
  if (!title || !(month >= 1 && month <= 12) || !(day >= 1 && day <= 31)) return null;
  const year = Number(p.year) >= 1900 && Number(p.year) <= 2100 ? Math.round(Number(p.year)) : null;
  const remind = Math.round(Number(p.remind_days));
  const row = {
    title,
    kind: ["birthday", "anniversary", "other"].includes(p.kind) ? p.kind : "other",
    month, day, year,
    repeats: p.repeats === "once" && year ? "once" : "yearly",
    remind_days: remind >= 0 && remind <= 60 ? remind : 7,
    notes: p.notes?.trim().slice(0, 1000) || null,
    relation: ["family", "friend", "work", "other"].includes(p.relation ?? "") ? p.relation : null,
    emoji: p.emoji ? String(p.emoji).slice(0, 16) : null,
    color: /^#[0-9a-f]{6}$/i.test(p.color ?? "") ? p.color : null,
    phone: p.phone?.replace(/[^\d+ ]/g, "").trim().slice(0, 30) || null,
    message: p.message?.trim().slice(0, 500) || null,
  };
  const db = await createClient();
  if (p.id && UUID.test(p.id)) {
    const { error } = await db.from("events").update(row).eq("id", p.id);
    refresh();
    return error ? null : p.id;
  }
  const { data } = await db.from("events").insert(row).select("id").single();
  refresh();
  return data?.id ?? null;
}

export async function patchPerson(id: string, patch: { gifts?: { text: string; done: boolean }[]; wished_years?: number[] }) {
  if (!UUID.test(id)) return false;
  const row: Record<string, unknown> = {};
  if (patch.gifts) row.gifts = patch.gifts.filter((g) => g.text?.trim()).slice(0, 30).map((g) => ({ text: g.text.trim().slice(0, 100), done: !!g.done }));
  if (patch.wished_years) row.wished_years = [...new Set(patch.wished_years.map(Number).filter((y) => y >= 1900 && y <= 2100))];
  const db = await createClient();
  const { error } = await db.from("events").update(row).eq("id", id);
  revalidatePath("/events");
  return !error;
}

export async function removePerson(id: string) {
  if (!UUID.test(id)) return;
  const db = await createClient();
  await db.from("events").delete().eq("id", id);
  refresh();
}
