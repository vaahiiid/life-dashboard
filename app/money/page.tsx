import { createClient } from "@/lib/supabase/server";
import { addMonths, londonToday } from "@/lib/dates";
import { BILL_COLS, ensureBills, FIXED_COLS, monthOf, storedUpTo, virtualBills, type Bill, type FixedBill } from "@/lib/bills";
import { tripTotal } from "@/lib/shopping";
import { MoneyBoard } from "@/components/money/board";
import { Nav } from "../nav";

export const dynamic = "force-dynamic";

type Row = { id: string; name: string; amount_gbp: number; due_date: string | null; paid: boolean; skipped: boolean; repeats: string; notes: string | null; fixed_bill_id: string | null };

const toBill = (r: Row, fixed: Map<string, FixedBill>): Bill => ({
  id: r.id, key: r.id, fixed_bill_id: r.fixed_bill_id, name: r.name, amount_gbp: Number(r.amount_gbp), due_date: r.due_date,
  paid: r.paid, skipped: r.skipped, repeats: r.repeats, notes: r.notes, emoji: r.fixed_bill_id ? fixed.get(r.fixed_bill_id)?.emoji ?? null : null,
});

/** Money: fixed monthly bills and one-off payments. Income is not shown (kept in the database, hidden for now). */
export default async function MoneyPage({ searchParams }: { searchParams: Promise<{ month?: string; pay?: string }> }) {
  const { month: m, pay } = await searchParams;
  const today = londonToday();
  const supabase = await createClient();

  // A "Paid?" link from an email opens that bill's month.
  let payDate: string | null = null;
  if (pay && /^[0-9a-f-]{36}$/i.test(pay)) {
    const { data } = await supabase.from("money_items").select("due_date").eq("id", pay).maybeSingle();
    payDate = data?.due_date ?? null;
  }
  const start = payDate ? monthOf(payDate) : m && /^\d{4}-\d{2}$/.test(m) ? `${m}-01` : monthOf(today);
  const end = addMonths(start, 1);

  const { data: u } = await supabase.auth.getUser();
  if (u.user) await ensureBills(supabase, [...new Set([monthOf(today), storedUpTo(today)])], u.user.id);

  const [{ data: fixedRows }, { data: inMonth }, { data: before }, { data: undated }, { data: trips }, { data: bankRows }] = await Promise.all([
    supabase.from("fixed_bills").select(FIXED_COLS).order("due_day").order("created_at"),
    supabase.from("money_items").select(BILL_COLS).eq("kind", "bill").gte("due_date", start).lt("due_date", end).order("due_date").order("name"),
    supabase.from("money_items").select(BILL_COLS).eq("kind", "bill").eq("paid", false).eq("skipped", false).lt("due_date", start).lt("due_date", today).order("due_date"),
    supabase.from("money_items").select(BILL_COLS).eq("kind", "bill").eq("paid", false).is("due_date", null).order("created_at"),
    supabase.from("shopping_trips").select("receipt_total,shopping_items(price)").gte("day", start).lt("day", end),
    supabase.from("bank_transactions").select("amount,category").gte("day", start).lt("day", end).neq("category", "Transfers"),
  ]);

  const fixed = (fixedRows ?? []) as FixedBill[];
  const fixedMap = new Map(fixed.map((f) => [f.id, f]));
  const stored = (inMonth ?? []) as Row[];
  const bills = [...stored.map((r) => toBill(r, fixedMap)), ...virtualBills(fixed, start, stored)].sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? "") || a.name.localeCompare(b.name));
  const earlier = [...((before ?? []) as Row[]), ...((undated ?? []) as Row[])].map((r) => toBill(r, fixedMap));
  const legacyMonthly = [...stored, ...((before ?? []) as Row[])].filter((r) => !r.fixed_bill_id && r.repeats === "monthly").map((r) => r.id);

  const shopping = (trips ?? []).reduce((a, t) => a + tripTotal(t as { receipt_total: number | null; shopping_items: { price: number }[] }), 0);
  const bankOut = (bankRows ?? []).filter((r) => Number(r.amount) < 0).reduce((a, r) => a - Number(r.amount), 0);

  return (
    <>
      <Nav current="money" />
      <h1>Money</h1>
      <MoneyBoard
        today={today}
        month={start}
        bills={bills}
        earlier={earlier}
        fixed={fixed}
        legacyMonthly={legacyMonthly}
        shopping={shopping}
        bank={{ has: !!bankRows?.length, out: bankOut }}
        openPay={pay && payDate ? pay : null}
      />
    </>
  );
}
