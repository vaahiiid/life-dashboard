"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { addMonths, londonToday } from "@/lib/dates";
import { dueIn, ensureBills, FIXED_COLS, monthOf, storedUpTo, type FixedBill } from "@/lib/bills";
import { date, money, str, uuidOrNull } from "@/lib/form";

const KINDS = ["bill", "income", "expense_total"];
const REPEATS = ["none", "monthly", "yearly"];

function refresh() {
  revalidatePath("/money");
  revalidatePath("/");
}

function fields(fd: FormData) {
  const kind = str(fd, "kind");
  const repeats = str(fd, "repeats");
  return {
    name: str(fd, "name"),
    kind: KINDS.includes(kind) ? kind : "bill",
    amount_gbp: money(fd, "amount_gbp"),
    due_date: date(fd, "due_date"),
    repeats: REPEATS.includes(repeats) ? repeats : "none",
    notes: str(fd, "notes") || null,
    source: str(fd, "source").slice(0, 40) || null,
    goal_id: uuidOrNull(fd, "goal_id"),
  };
}

export async function addMoneyItem(fd: FormData) {
  const f = fields(fd);
  if (!f.name || f.amount_gbp == null) return;
  const supabase = await createClient();
  await supabase.from("money_items").insert(f);
  refresh();
}

export async function updateMoneyItem(fd: FormData) {
  const id = str(fd, "id");
  const f = fields(fd);
  if (!id || !f.name || f.amount_gbp == null) return;
  const supabase = await createClient();
  await supabase.from("money_items").update({ ...f, paid: str(fd, "paid") === "on" }).eq("id", id);
  refresh();
  redirect("/money");
}

/** Marks paid (or received). A repeating item gets its next one added automatically. */
export async function markPaid(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  const { data: item } = await supabase
    .from("money_items")
    .select("name,kind,amount_gbp,due_date,repeats,notes,source,goal_id,paid")
    .eq("id", id)
    .maybeSingle();
  if (!item || item.paid) return;
  await supabase.from("money_items").update({ paid: true }).eq("id", id);
  if (item.due_date && item.repeats !== "none") {
    const next = addMonths(item.due_date, item.repeats === "monthly" ? 1 : 12);
    const { data: exists } = await supabase
      .from("money_items")
      .select("id")
      .eq("name", item.name)
      .eq("due_date", next)
      .limit(1);
    if (!exists?.length) {
      const { paid: _paid, ...rest } = item;
      void _paid;
      await supabase.from("money_items").insert({ ...rest, due_date: next, paid: false });
    }
  }
  refresh();
}

export async function markUnpaid(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("money_items").update({ paid: false }).eq("id", id);
  refresh();
}

export async function deleteMoneyItem(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("money_items").delete().eq("id", id);
  refresh();
  redirect("/money");
}

// ---------- Money v2: fixed monthly bills ----------


function refreshAll() {
  revalidatePath("/money");
  revalidatePath("/calendar");
  revalidatePath("/");
}

const cleanName = (s: unknown) => String(s ?? "").trim().slice(0, 80);
const cleanAmount = (n: unknown) => {
  const v = Number(String(n ?? "").replace(/[£,\s]/g, ""));
  return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : null;
};
const cleanDay = (n: unknown) => Math.min(31, Math.max(1, Math.round(Number(n)) || 1));
const isMonth = (s: unknown) => typeof s === "string" && /^\d{4}-\d{2}-01$/.test(s);

/** Adds a bill that goes out on the same day every month. */
export async function addFixedBill(input: { name: string; amount: string; day: number; emoji: string | null; notes?: string; startsMonth: string }) {
  const name = cleanName(input.name);
  const amount = cleanAmount(input.amount);
  if (!name || amount == null || !isMonth(input.startsMonth)) return { error: "Please fill in the name and amount." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("fixed_bills")
    .insert({ name, amount_gbp: amount, due_day: cleanDay(input.day), emoji: input.emoji || null, notes: input.notes?.trim() || null, starts_month: input.startsMonth })
    .select(FIXED_COLS)
    .single();
  if (error) return { error: error.message };
  const { data: u } = await supabase.auth.getUser();
  if (u.user) await ensureBills(supabase, [monthOf(londonToday()), storedUpTo()], u.user.id);
  refreshAll();
  return { bill: data as FixedBill };
}

/** Changes a fixed bill. Unpaid copies from this month on follow the change; paid and past ones keep their history. */
export async function updateFixedBill(id: string, input: { name: string; amount: string; day: number; emoji: string | null; notes?: string }) {
  const name = cleanName(input.name);
  const amount = cleanAmount(input.amount);
  if (!id || !name || amount == null) return { error: "Please fill in the name and amount." };
  const day = cleanDay(input.day);
  const supabase = await createClient();
  const { error } = await supabase.from("fixed_bills").update({ name, amount_gbp: amount, due_day: day, emoji: input.emoji || null, notes: input.notes?.trim() || null }).eq("id", id);
  if (error) return { error: error.message };
  const { data: copies } = await supabase.from("money_items").select("id,bill_month").eq("fixed_bill_id", id).eq("paid", false).gte("bill_month", monthOf(londonToday()));
  for (const c of copies ?? []) {
    await supabase.from("money_items").update({ name, amount_gbp: amount, due_date: dueIn(c.bill_month, day), notes: input.notes?.trim() || null }).eq("id", c.id);
  }
  refreshAll();
  return { ok: true };
}

/** Stops a fixed bill from next month (this month's one stays). Nothing is deleted; it can be restarted. */
export async function stopFixedBill(id: string, stop: boolean) {
  const supabase = await createClient();
  const next = addMonths(monthOf(londonToday()), 1);
  await supabase.from("fixed_bills").update({ ended_month: stop ? next : null }).eq("id", id);
  refreshAll();
  return { ended_month: stop ? next : null };
}

/** Paid? Yes / not yet. A future month's bill is stored first. Old-style repeating items still add their next one. */
export async function setBillPaid(ref: { id?: string | null; fixedId?: string; month?: string }, paid: boolean) {
  const supabase = await createClient();
  let id = ref.id ?? null;
  if (!id && ref.fixedId && isMonth(ref.month)) {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return { error: "Please sign in again." };
    await ensureBills(supabase, [ref.month!], u.user.id);
    const { data } = await supabase.from("money_items").select("id").eq("fixed_bill_id", ref.fixedId).eq("bill_month", ref.month!).maybeSingle();
    id = data?.id ?? null;
  }
  if (!id) return { error: "Bill not found." };
  const { data: item } = await supabase.from("money_items").select("name,kind,amount_gbp,due_date,repeats,notes,source,goal_id,paid,fixed_bill_id").eq("id", id).maybeSingle();
  if (!item) return { error: "Bill not found." };
  await supabase.from("money_items").update({ paid, paid_at: paid ? new Date().toISOString() : null, ...(paid ? { skipped: false } : {}) }).eq("id", id);
  if (paid && !item.paid && !item.fixed_bill_id && item.due_date && item.repeats !== "none") {
    const next = addMonths(item.due_date, item.repeats === "monthly" ? 1 : 12);
    const { data: exists } = await supabase.from("money_items").select("id").eq("name", item.name).eq("due_date", next).limit(1);
    if (!exists?.length) {
      const { paid: _p, fixed_bill_id: _f, ...rest } = item;
      void _p; void _f;
      await supabase.from("money_items").insert({ ...rest, due_date: next, paid: false });
    }
  }
  refreshAll();
  return { id };
}

/** "Not this month": the bill stays on record but is left out of totals and reminders. */
export async function setBillSkipped(ref: { id?: string | null; fixedId?: string; month?: string }, skipped: boolean) {
  const supabase = await createClient();
  let id = ref.id ?? null;
  if (!id && ref.fixedId && isMonth(ref.month)) {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return { error: "Please sign in again." };
    await ensureBills(supabase, [ref.month!], u.user.id);
    const { data } = await supabase.from("money_items").select("id").eq("fixed_bill_id", ref.fixedId).eq("bill_month", ref.month!).maybeSingle();
    id = data?.id ?? null;
  }
  if (!id) return { error: "Bill not found." };
  await supabase.from("money_items").update({ skipped, ...(skipped ? { paid: false, paid_at: null } : {}) }).eq("id", id);
  refreshAll();
  return { id };
}

/** A one-off payment on a date (not every month). */
export async function addOneOffBill(input: { name: string; amount: string; date: string }) {
  const name = cleanName(input.name);
  const amount = cleanAmount(input.amount);
  if (!name || amount == null || !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { error: "Please fill in the name, amount and date." };
  const supabase = await createClient();
  const { error } = await supabase.from("money_items").insert({ name, kind: "bill", amount_gbp: amount, due_date: input.date, repeats: "none" });
  if (error) return { error: error.message };
  refreshAll();
  return { ok: true };
}

/**
 * Turns an older "repeats monthly" bill into a fixed monthly bill. The item itself is kept and
 * becomes this month's copy, so nothing is lost and it is not shown twice.
 */
export async function makeFixed(itemId: string) {
  const supabase = await createClient();
  const { data: i } = await supabase.from("money_items").select("id,name,amount_gbp,due_date,notes,fixed_bill_id").eq("id", itemId).maybeSingle();
  if (!i || i.fixed_bill_id || !i.due_date) return { error: "This one can't be changed." };
  const month = monthOf(i.due_date);
  const { data: f, error } = await supabase
    .from("fixed_bills")
    .insert({ name: i.name, amount_gbp: i.amount_gbp, due_day: Number(i.due_date.slice(8, 10)), notes: i.notes, starts_month: month })
    .select("id")
    .single();
  if (error || !f) return { error: error?.message ?? "Could not save." };
  // Link this item and any later copies the old "repeat" made (e.g. next month's), so none is shown twice.
  const { data: later } = await supabase.from("money_items").select("id,due_date").eq("kind", "bill").eq("name", i.name).is("fixed_bill_id", null).gte("due_date", i.due_date).order("due_date");
  const seen = new Set<string>();
  for (const l of later ?? []) {
    const m = monthOf(l.due_date!);
    if (seen.has(m)) continue;
    seen.add(m);
    await supabase.from("money_items").update({ fixed_bill_id: f.id, bill_month: m, repeats: "none" }).eq("id", l.id);
  }
  const { data: u } = await supabase.auth.getUser();
  if (u.user) await ensureBills(supabase, [monthOf(londonToday()), storedUpTo()], u.user.id);
  refreshAll();
  return { ok: true };
}
