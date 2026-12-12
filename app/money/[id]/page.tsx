import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { deleteMoneyItem, updateMoneyItem } from "../actions";
import { Nav } from "../../nav";

export const dynamic = "force-dynamic";

export default async function EditMoneyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: i }, { data: goals }] = await Promise.all([
    supabase.from("money_items").select("id,name,kind,amount_gbp,due_date,repeats,paid,notes,goal_id").eq("id", id).maybeSingle(),
    supabase.from("goals").select("id,title").is("done_at", null).order("created_at"),
  ]);
  if (!i) notFound();

  return (
    <>
      <Nav current="money" />
      <h1>Edit {i.name}</h1>
      <section className="card">
        <form className="stack" action={updateMoneyItem}>
          <input type="hidden" name="id" value={i.id} />
          <div className="row" style={{ marginTop: 0 }}>
            <label>
              Type
              <select name="kind" defaultValue={i.kind}>
                <option value="bill">Bill / payment</option>
                <option value="income">Income</option>
                <option value="expense_total">Spending</option>
              </select>
            </label>
            <label>
              Name
              <input name="name" defaultValue={i.name} required />
            </label>
          </div>
          <div className="row" style={{ marginTop: 0 }}>
            <label>
              Amount (£)
              <input name="amount_gbp" inputMode="decimal" defaultValue={String(i.amount_gbp)} required style={{ width: 120 }} />
            </label>
            <label>
              Date
              <input name="due_date" type="date" defaultValue={i.due_date ?? ""} />
            </label>
            <label>
              Repeats
              <select name="repeats" defaultValue={i.repeats}>
                <option value="none">Once</option>
                <option value="monthly">Every month</option>
                <option value="yearly">Every year</option>
              </select>
            </label>
          </div>
          <label>
            Linked goal (optional)
            <select name="goal_id" defaultValue={i.goal_id ?? ""}>
              <option value="">None</option>
              {(goals ?? []).map((g) => (
                <option key={g.id} value={g.id}>{g.title}</option>
              ))}
            </select>
          </label>
          <label>
            Notes
            <textarea name="notes" defaultValue={i.notes ?? ""} rows={2} />
          </label>
          <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <input type="checkbox" name="paid" defaultChecked={i.paid} /> Paid / received
          </label>
          <div className="row-between">
            <Link href="/money">Cancel</Link>
            <button>Save</button>
          </div>
        </form>
      </section>
      <form action={deleteMoneyItem}>
        <input type="hidden" name="id" value={i.id} />
        <button className="danger">Delete</button>
      </form>
    </>
  );
}
