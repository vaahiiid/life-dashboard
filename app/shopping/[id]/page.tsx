import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { gbp } from "@/lib/dates";
import { CATEGORIES, shortDay } from "@/lib/shopping";
import { addItem, deleteItem, deleteTrip, updateItem, updateTrip } from "../actions";
import { Nav } from "../../nav";

type Item = { id: string; name: string; category: string; qty: number; price: number };

export default async function TripPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: t }, { data: items }] = await Promise.all([
    supabase.from("shopping_trips").select("id,shop,day,receipt_total,notes").eq("id", id).maybeSingle(),
    supabase.from("shopping_items").select("id,name,category,qty,price").eq("trip_id", id).order("created_at"),
  ]);
  if (!t) notFound();
  const list = (items ?? []) as Item[];
  const sum = list.reduce((a, i) => a + Number(i.price), 0);
  const diff = t.receipt_total != null && list.length ? Number(t.receipt_total) - sum : 0;

  return (
    <>
      <Nav current="shopping" />
      <Link href="/shopping" className="inline-flex items-center gap-1 text-sm font-medium"><ArrowLeft className="size-4" /> Shopping</Link>
      <div className="row-between" style={{ alignItems: "baseline", marginTop: 8 }}>
        <h1>{t.shop}</h1>
        <strong style={{ fontSize: "1.3rem" }}>{gbp(list.length ? sum : t.receipt_total ?? 0)}</strong>
      </div>
      <p className="meta">{shortDay(t.day)} · {list.length} item{list.length === 1 ? "" : "s"}</p>
      {Math.abs(diff) >= 0.01 && (
        <p className="meta" style={{ color: "#b54708", whiteSpace: "normal" }}>
          Items add up to {gbp(sum)} but the receipt says {gbp(t.receipt_total)}. Check for a missing item or a discount.
        </p>
      )}

      <section className="card">
        <h2>Items</h2>
        <datalist id="cats">{CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
        {list.length === 0 && <p className="meta">No items yet. Add them below.</p>}
        <div className="grid gap-2">
          {list.map((i) => (
            <div key={i.id} className="flex flex-wrap items-center gap-2">
              <form action={updateItem} className="flex flex-1 flex-wrap items-center gap-2">
                <input type="hidden" name="id" value={i.id} />
                <input type="hidden" name="trip_id" value={t.id} />
                <input name="name" defaultValue={i.name} required aria-label="Item" style={{ flex: "3 1 140px" }} />
                <input name="category" defaultValue={i.category} list="cats" aria-label="Type" style={{ flex: "2 1 110px" }} />
                <input name="qty" defaultValue={Number(i.qty)} inputMode="decimal" aria-label="Quantity" style={{ width: 56 }} />
                <input name="price" defaultValue={Number(i.price).toFixed(2)} inputMode="decimal" aria-label="Price £" style={{ width: 80 }} />
                <button data-variant="outline" className="h-9 rounded-md border px-3 text-sm">Save</button>
              </form>
              <form action={deleteItem}>
                <input type="hidden" name="id" value={i.id} />
                <input type="hidden" name="trip_id" value={t.id} />
                <button data-variant="ghost" aria-label={`Remove ${i.name}`} className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:text-destructive"><Trash2 className="size-4" /></button>
              </form>
            </div>
          ))}
        </div>
        <form action={addItem} className="flex flex-wrap items-center gap-2" style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
          <input type="hidden" name="trip_id" value={t.id} />
          <input name="name" placeholder="Add item, e.g. Milk 2L" required style={{ flex: "3 1 140px" }} />
          <input name="category" placeholder="Type" list="cats" style={{ flex: "2 1 110px" }} />
          <input name="qty" placeholder="Qty" inputMode="decimal" style={{ width: 56 }} />
          <input name="price" placeholder="£" inputMode="decimal" required style={{ width: 80 }} />
          <button>Add</button>
        </form>
        <p className="meta" style={{ marginTop: 6, whiteSpace: "normal" }}>Price is what you paid for that line. Use the same item name each time so you can compare prices.</p>
      </section>

      <section className="card">
        <h2>Shop details</h2>
        <form action={updateTrip} className="grid gap-3">
          <input type="hidden" name="id" value={t.id} />
          <label>Shop<input name="shop" defaultValue={t.shop} required /></label>
          <label>Date<input type="date" name="day" defaultValue={t.day} /></label>
          <label>Receipt total £ (optional)<input name="receipt_total" inputMode="decimal" defaultValue={t.receipt_total ?? ""} /></label>
          <label>Notes<textarea name="notes" defaultValue={t.notes ?? ""} rows={2} /></label>
          <button>Save</button>
        </form>
        <form action={deleteTrip} style={{ marginTop: 12 }}>
          <input type="hidden" name="id" value={t.id} />
          <button className="danger">Delete this shop and its items</button>
        </form>
      </section>
    </>
  );
}
