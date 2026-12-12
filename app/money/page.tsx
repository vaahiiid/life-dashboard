import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { addMonths, formatShortDate, gbp, londonToday } from "@/lib/dates";
import { addMoneyItem, markPaid, markUnpaid } from "./actions";
import { Nav } from "../nav";

export const dynamic = "force-dynamic";

const REPEAT_LABELS: Record<string, string> = { none: "", monthly: "monthly", yearly: "yearly" };

type Item = { id: string; name: string; kind: string; amount_gbp: number; due_date: string | null; repeats: string; paid: boolean };

export default async function MoneyPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { month: m } = await searchParams;
  const today = londonToday();
  const month = m && /^\d{4}-\d{2}$/.test(m) ? m : today.slice(0, 7);
  const start = `${month}-01`;
  const end = addMonths(start, 1);
  const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${start}T12:00:00Z`));

  const supabase = await createClient();
  const [{ data: inMonth }, { data: overdue }, { data: undated }] = await Promise.all([
    supabase.from("money_items").select("id,name,kind,amount_gbp,due_date,repeats,paid").gte("due_date", start).lt("due_date", end).order("due_date"),
    supabase.from("money_items").select("id,name,kind,amount_gbp,due_date,repeats,paid").eq("paid", false).lt("due_date", today).lt("due_date", start).order("due_date"),
    supabase.from("money_items").select("id,name,kind,amount_gbp,due_date,repeats,paid").is("due_date", null).order("created_at"),
  ]);
  const items = (inMonth ?? []) as Item[];
  const sum = (list: Item[]) => list.reduce((a, b) => a + Number(b.amount_gbp), 0);
  const income = items.filter((i) => i.kind === "income");
  const bills = items.filter((i) => i.kind === "bill");
  const spending = items.filter((i) => i.kind === "expense_total");
  const out = sum(bills) + sum(spending);
  const left = sum(income) - out;
  const unpaidBills = bills.filter((b) => !b.paid);

  const row = (i: Item) => (
    <li key={i.id}>
      <form action={i.paid ? markUnpaid : markPaid}>
        <input type="hidden" name="id" value={i.id} />
        <button className="tick" aria-label={i.paid ? "Mark not paid" : "Mark paid"}>{i.paid ? "✓" : ""}</button>
      </form>
      <Link href={`/money/${i.id}`} className="title grow" style={i.paid ? { color: "var(--muted)" } : undefined}>
        {i.name}
        <br />
        <span className="meta">
          {i.due_date ? formatShortDate(i.due_date) : "No date"}
          {REPEAT_LABELS[i.repeats] ? ` · ${REPEAT_LABELS[i.repeats]}` : ""}
          {i.due_date && !i.paid && i.due_date < today && i.kind === "bill" ? " · overdue" : ""}
        </span>
      </Link>
      <strong style={{ color: i.kind === "income" ? "#16a34a" : undefined }}>
        {i.kind === "income" ? "+" : "−"}
        {gbp(i.amount_gbp)}
      </strong>
    </li>
  );

  const prevMonth = addMonths(start, -1).slice(0, 7);
  const nextMonth = addMonths(start, 1).slice(0, 7);

  return (
    <>
      <Nav current="money" />
      <div className="row-between" style={{ alignItems: "baseline" }}>
        <h1>{monthName}</h1>
        <span className="meta">
          <Link href={`/money?month=${prevMonth}`}>← Prev</Link>
          {"  ·  "}
          <Link href="/money">This month</Link>
          {"  ·  "}
          <Link href={`/money?month=${nextMonth}`}>Next →</Link>
        </span>
      </div>

      <section className="card">
        <div className="row-between"><span>Income</span><strong style={{ color: "#16a34a" }}>{gbp(sum(income))}</strong></div>
        <div className="row-between"><span>Bills and spending</span><strong>{gbp(out)}</strong></div>
        <div className="row-between" style={{ borderTop: "1px solid var(--line)", paddingTop: 6, marginTop: 6 }}>
          <span>Left over</span>
          <strong style={{ color: left < 0 ? "#dc2626" : "#16a34a" }}>{gbp(left)}</strong>
        </div>
        <p className="meta" style={{ marginTop: 6 }}>
          {unpaidBills.length ? `${unpaidBills.length} bill${unpaidBills.length > 1 ? "s" : ""} still to pay: ${gbp(sum(unpaidBills))}` : "All bills this month are paid."}
        </p>
      </section>

      {(overdue ?? []).length > 0 && (
        <section className="card" style={{ borderColor: "#dc2626" }}>
          <h2>Overdue from earlier months</h2>
          <ul className="items">{(overdue as Item[]).map(row)}</ul>
        </section>
      )}

      <section className="card">
        <h2>Bills and payments</h2>
        {bills.length ? <ul className="items">{bills.map(row)}</ul> : <p className="empty">None this month.</p>}
      </section>
      <section className="card">
        <h2>Income</h2>
        {income.length ? <ul className="items">{income.map(row)}</ul> : <p className="empty">None this month.</p>}
      </section>
      {spending.length > 0 && (
        <section className="card">
          <h2>Other spending</h2>
          <ul className="items">{spending.map(row)}</ul>
        </section>
      )}
      {(undated ?? []).length > 0 && (
        <section className="card">
          <h2>No date</h2>
          <ul className="items">{(undated as Item[]).map(row)}</ul>
        </section>
      )}

      <section className="card">
        <h2>Add</h2>
        <form className="row" action={addMoneyItem} style={{ marginTop: 0 }}>
          <select name="kind" defaultValue="bill">
            <option value="bill">Bill / payment</option>
            <option value="income">Income</option>
            <option value="expense_total">Spending</option>
          </select>
          <input name="name" placeholder="e.g. Rent, Salary, Phone" required style={{ flex: "1 1 140px" }} />
          <input name="amount_gbp" inputMode="decimal" placeholder="£" required style={{ width: 90 }} />
          <input name="due_date" type="date" defaultValue={month === today.slice(0, 7) ? today : start} />
          <select name="repeats" defaultValue="none">
            <option value="none">Once</option>
            <option value="monthly">Every month</option>
            <option value="yearly">Every year</option>
          </select>
          <button>Add</button>
        </form>
        <p className="meta" style={{ whiteSpace: "normal", marginTop: 8 }}>
          Tick ✓ when paid or received. Repeating items add next month&apos;s (or next year&apos;s) automatically when ticked.
        </p>
      </section>
    </>
  );
}
