import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, addMonths, londonToday } from "./dates";

/** A fixed monthly bill: the same amount on the same day every month. */
export type FixedBill = {
  id: string;
  user_id?: string;
  name: string;
  amount_gbp: number;
  due_day: number;
  emoji: string | null;
  notes: string | null;
  starts_month: string;
  ended_month: string | null;
};

/** One bill in one month. `id` is null when the month has not started yet (nothing stored). */
export type Bill = {
  id: string | null;
  key: string;
  fixed_bill_id: string | null;
  name: string;
  amount_gbp: number;
  due_date: string | null;
  paid: boolean;
  skipped: boolean;
  repeats: string;
  emoji: string | null;
  notes: string | null;
};

export const FIXED_COLS = "id,user_id,name,amount_gbp,due_day,emoji,notes,starts_month,ended_month";
export const BILL_COLS = "id,name,amount_gbp,due_date,paid,skipped,repeats,notes,fixed_bill_id";

export const BILL_EMOJI = ["🏠", "⚡", "🔥", "💧", "📱", "🌐", "📺", "🚗", "🛡️", "💳", "🏦", "🎓", "🏋️", "🎵", "☁️", "🧾"];

/** First day of the month that holds a date. */
export const monthOf = (d: string) => `${d.slice(0, 7)}-01`;

/** The bill's date in a month: day 31 becomes the 30th, 29th or 28th in shorter months. */
export function dueIn(monthStart: string, day: number) {
  const last = Number(addDays(addMonths(monthStart, 1), -1).slice(8, 10));
  return `${monthStart.slice(0, 8)}${String(Math.min(day, last)).padStart(2, "0")}`;
}

export function appliesTo(f: Pick<FixedBill, "starts_month" | "ended_month">, monthStart: string) {
  return f.starts_month <= monthStart && (!f.ended_month || monthStart < f.ended_month);
}

export function ordinal(n: number) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${s}`;
}

/**
 * Months whose bills are stored: everything up to the month of "3 days from now", so the
 * 2-day reminder for a bill on the 1st or 2nd of next month can be sent. Later months are
 * shown from the fixed bills without storing anything.
 */
export function storedUpTo(today = londonToday()) {
  return monthOf(addDays(today, 3));
}

/**
 * Makes sure every fixed bill has its copy for each given month (adds missing ones only,
 * never changes or removes anything). With the admin client, pass no userId to do every user.
 */
export async function ensureBills(db: SupabaseClient, months: string[], userId?: string) {
  let q = db.from("fixed_bills").select(FIXED_COLS);
  if (userId) q = q.eq("user_id", userId);
  const { data } = await q;
  const rows = [];
  for (const f of (data ?? []) as (FixedBill & { user_id: string })[]) {
    for (const m of months) {
      if (!appliesTo(f, m)) continue;
      rows.push({ user_id: f.user_id, name: f.name, kind: "bill", amount_gbp: f.amount_gbp, due_date: dueIn(m, f.due_day), repeats: "none", notes: f.notes, fixed_bill_id: f.id, bill_month: m, paid: false });
    }
  }
  if (!rows.length) return;
  const { error } = await db.from("money_items").upsert(rows, { onConflict: "fixed_bill_id,bill_month", ignoreDuplicates: true });
  if (error) console.error("ensureBills", error.message);
}

/** Fixed bills that apply to a month but have no stored copy yet (future months). */
export function virtualBills(fixed: FixedBill[], monthStart: string, stored: { fixed_bill_id: string | null }[]): Bill[] {
  const have = new Set(stored.map((s) => s.fixed_bill_id).filter(Boolean));
  return fixed
    .filter((f) => appliesTo(f, monthStart) && !have.has(f.id))
    .map((f) => ({ id: null, key: `${f.id}:${monthStart}`, fixed_bill_id: f.id, name: f.name, amount_gbp: Number(f.amount_gbp), due_date: dueIn(monthStart, f.due_day), paid: false, skipped: false, repeats: "none", emoji: f.emoji, notes: f.notes }));
}
