"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { toast, Toaster } from "sonner";
import { AlertTriangle, ArrowLeft, CheckCircle2, Minus, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { deleteTrip, removeTripItem, saveTripItem, updateTrip } from "@/app/shopping/actions";
import { AISLE_ORDER, emojiFor, guessCategory, shopColour } from "@/lib/shopping";
import { cn } from "@/lib/utils";

export type TripItem = { id: string; name: string; category: string; qty: number; price: number };
type Trip = { id: string; shop: string; day: string; receipt_total: number | null; notes: string | null };

const GREEN = "#12b76a";
const TEAL = "#0e9384";
const money = (n: number) => `£${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmt = (d: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

export function TripView({ trip, items: initial, scanned, ticked }: { trip: Trip; items: TripItem[]; scanned: number | null; ticked: number }) {
  const [items, setItems] = useState(initial);
  useEffect(() => setItems(initial), [initial]);
  const [editing, setEditing] = useState<TripItem | "new" | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [, start] = useTransition();

  useEffect(() => {
    if (scanned == null) return;
    window.history.replaceState(null, "", `/shopping/${trip.id}`);
  }, [scanned, trip.id]);

  const sum = items.reduce((a, i) => a + i.price, 0);
  const total = items.length ? sum : trip.receipt_total ?? 0;
  const diff = trip.receipt_total != null && items.length ? trip.receipt_total - sum : 0;
  const matches = trip.receipt_total != null && items.length > 0 && Math.abs(diff) < 0.01;
  const groups = AISLE_ORDER.concat("Groceries").filter((c, k, a) => a.indexOf(c) === k)
    .map((c) => [c, items.filter((i) => (AISLE_ORDER.includes(i.category) ? i.category : "Other") === c)] as const)
    .filter(([, l]) => l.length);

  function save(i: Omit<TripItem, "id"> & { id?: string }) {
    setEditing(null);
    start(async () => {
      const r = await saveTripItem(trip.id, i);
      if ("error" in r && r.error) { toast.error(r.error); return; }
      if (r.item) {
        const saved = { ...r.item, qty: Number(r.item.qty), price: Number(r.item.price) };
        setItems((l) => (i.id ? l.map((x) => (x.id === i.id ? saved : x)) : [...l, saved]));
        toast.success(i.id ? "Saved" : `Added ${saved.name}`);
      }
    });
  }

  function remove(i: TripItem) {
    setEditing(null);
    setItems((l) => l.filter((x) => x.id !== i.id));
    start(() => removeTripItem(trip.id, i.id));
    toast(`Removed ${i.name}`);
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <Toaster position="top-center" richColors />
      <Link href="/shopping" className="inline-flex items-center gap-1 text-sm font-medium no-underline"><ArrowLeft className="size-4" /> Groceries</Link>

      {scanned != null && (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-start gap-3 rounded-2xl px-4 py-3 text-sm" style={{ background: "#ecfdf3", color: "#05603a" }}>
          <Sparkles className="mt-0.5 size-5 shrink-0" />
          <div>
            <div className="font-semibold">Read {scanned} item{scanned === 1 ? "" : "s"} from your receipt.</div>
            <div>Check them below and tap any line to fix it.{ticked ? ` ${ticked} item${ticked === 1 ? " was" : "s were"} ticked off your shopping list.` : ""}</div>
          </div>
        </motion.div>
      )}

      {/* Receipt header */}
      <section className="rounded-3xl border bg-card p-5 shadow-sm">
        <div className="flex items-center gap-4">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-full text-xl font-bold text-white" style={{ background: shopColour(trip.shop) }}>{trip.shop.trim().charAt(0).toUpperCase()}</span>
          <div className="min-w-0 flex-1">
            <h1 className="m-0 truncate text-2xl font-bold">{trip.shop}</h1>
            <div className="text-sm text-muted-foreground">{fmt(trip.day)}</div>
          </div>
          <button type="button" data-variant="outline" onClick={() => setDetailsOpen(true)} aria-label="Edit shop details" className="flex size-10 shrink-0 items-center justify-center rounded-full border"><Pencil className="size-4" /></button>
        </div>
        <div className="mt-4 flex items-end justify-between border-t border-dashed pt-4">
          <div className="text-sm text-muted-foreground">{items.length} item{items.length === 1 ? "" : "s"}</div>
          <div className="text-3xl font-bold tracking-tight">{money(total)}</div>
        </div>
        {matches && <div className="mt-2 flex items-center gap-1.5 text-sm font-medium" style={{ color: GREEN }}><CheckCircle2 className="size-4" /> Matches the receipt total</div>}
        {Math.abs(diff) >= 0.01 && (
          <div className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>Items add up to {money(sum)}, but the receipt says {money(trip.receipt_total!)} ({diff > 0 ? `${money(diff)} missing` : `${money(-diff)} too much`}). Check for a missed item or a discount.</span>
          </div>
        )}
        {trip.notes && trip.notes !== "Read from a receipt photo" && <p className="m-0 mt-3 text-sm text-muted-foreground">{trip.notes}</p>}
      </section>

      {/* Items */}
      <section className="rounded-3xl border bg-card p-4 shadow-sm sm:p-5">
        <div className="flex items-center justify-between">
          <h2 className="m-0 text-lg font-semibold">Items</h2>
          <button type="button" data-variant="primary" onClick={() => setEditing("new")} className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold text-white" style={{ background: GREEN }}><Plus className="size-4" /> Add item</button>
        </div>
        {items.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">No items listed. Add them to compare prices later, or leave it as a total.</p>
        ) : (
          groups.map(([cat, list]) => (
            <div key={cat} className="mt-4">
              <div className="mb-1 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <span className="flex items-center gap-2"><span className="text-base">{emojiFor(cat)}</span>{cat}</span>
                <span>{money(list.reduce((a, i) => a + i.price, 0))}</span>
              </div>
              <ul className="m-0 list-none divide-y rounded-2xl border p-0">
                {list.map((i) => (
                  <li key={i.id}>
                    <button type="button" data-variant="ghost" onClick={() => setEditing(i)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-muted/50">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{i.name}</span>
                        {i.qty !== 1 && <span className="block text-xs text-muted-foreground">{i.qty} × {money(i.price / i.qty)}</span>}
                      </span>
                      <span className="font-semibold tabular-nums">{money(i.price)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>

      <ItemSheet item={editing} onClose={() => setEditing(null)} onSave={save} onRemove={remove} />
      <DetailsSheet open={detailsOpen} onOpenChange={setDetailsOpen} trip={trip} />
    </div>
  );
}

function ItemSheet({ item, onClose, onSave, onRemove }: { item: TripItem | "new" | null; onClose: () => void; onSave: (i: Omit<TripItem, "id"> & { id?: string }) => void; onRemove: (i: TripItem) => void }) {
  const [name, setName] = useState("");
  const [cat, setCat] = useState("Groceries");
  const [qty, setQty] = useState(1);
  const [price, setPrice] = useState("");
  const [catTouched, setCatTouched] = useState(false);
  useEffect(() => {
    if (!item) return;
    if (item === "new") { setName(""); setCat("Groceries"); setQty(1); setPrice(""); setCatTouched(false); }
    else { setName(item.name); setCat(item.category); setQty(item.qty); setPrice(item.price.toFixed(2)); setCatTouched(true); }
  }, [item]);
  const isNew = item === "new";
  const p = Number(price);
  return (
    <Drawer open={!!item} onOpenChange={(v) => !v && onClose()}>
      <DrawerContent>
        <DrawerTitle className="text-xl font-semibold">{isNew ? "Add an item" : "Edit item"}</DrawerTitle>
        <DrawerDescription className="sr-only">Name, type, quantity and price paid</DrawerDescription>
        <div className="mt-3 grid gap-4">
          <label className="grid gap-1.5 text-sm font-medium">Item
            <input value={name} onChange={(e) => { setName(e.target.value); if (!catTouched) setCat(guessCategory(e.target.value)); }} placeholder="e.g. Semi skimmed milk 2L" className="h-11 rounded-xl border bg-background px-3" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5 text-sm font-medium">How many
              <div className="flex h-11 items-center justify-between rounded-xl border bg-background px-1">
                <button type="button" data-variant="ghost" aria-label="One less" onClick={() => setQty((q) => Math.max(1, Math.round((q - 1) * 1000) / 1000))} className="flex size-9 items-center justify-center rounded-lg"><Minus className="size-4" /></button>
                <span className="font-semibold tabular-nums">{qty}</span>
                <button type="button" data-variant="ghost" aria-label="One more" onClick={() => setQty((q) => Math.round((q + 1) * 1000) / 1000)} className="flex size-9 items-center justify-center rounded-lg"><Plus className="size-4" /></button>
              </div>
            </div>
            <label className="grid gap-1.5 text-sm font-medium">Paid for the line
              <div className="flex h-11 items-center rounded-xl border bg-background px-3"><span className="text-muted-foreground">£</span><input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="0.00" className="h-full min-w-0 flex-1 border-0 bg-transparent px-1 outline-none" /></div>
            </label>
          </div>
          {qty > 1 && p > 0 && <div className="-mt-2 text-sm text-muted-foreground">{money(p / qty)} each</div>}
          <div>
            <div className="mb-2 text-sm font-medium">Type</div>
            <div className="flex flex-wrap gap-2">
              {AISLE_ORDER.map((c) => (
                <button key={c} type="button" data-variant="outline" onClick={() => { setCat(c); setCatTouched(true); }} className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm", cat === c && "border-transparent text-white")} style={cat === c ? { background: TEAL } : undefined}>{emojiFor(c)} {c}</button>
              ))}
            </div>
          </div>
          <button type="button" data-variant="primary" disabled={!name.trim() || !(p >= 0) || price.trim() === ""} onClick={() => onSave({ id: isNew ? undefined : (item as TripItem).id, name, category: cat, qty, price: p })} className="h-12 rounded-2xl text-base font-semibold text-white disabled:opacity-50" style={{ background: GREEN }}>{isNew ? "Add" : "Save"}</button>
          {!isNew && item && <button type="button" data-variant="ghost" onClick={() => onRemove(item)} className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl text-sm font-medium text-destructive"><Trash2 className="size-4" /> Remove this item</button>}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function DetailsSheet({ open, onOpenChange, trip }: { open: boolean; onOpenChange: (v: boolean) => void; trip: Trip }) {
  const [confirm, setConfirm] = useState(false);
  useEffect(() => { if (!open) setConfirm(false); }, [open]);
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerTitle className="text-xl font-semibold">Shop details</DrawerTitle>
        <DrawerDescription className="sr-only">Shop name, date, receipt total and notes</DrawerDescription>
        <form action={updateTrip} onSubmit={() => onOpenChange(false)} className="mt-3 grid gap-3">
          <input type="hidden" name="id" value={trip.id} />
          <label className="grid gap-1.5 text-sm font-medium">Shop<input name="shop" defaultValue={trip.shop} required className="h-11 rounded-xl border bg-background px-3" /></label>
          <label className="grid gap-1.5 text-sm font-medium">Date<input type="date" name="day" defaultValue={trip.day} className="h-11 rounded-xl border bg-background px-3" /></label>
          <label className="grid gap-1.5 text-sm font-medium">Receipt total £ (optional)<input name="receipt_total" inputMode="decimal" defaultValue={trip.receipt_total ?? ""} className="h-11 rounded-xl border bg-background px-3" /></label>
          <label className="grid gap-1.5 text-sm font-medium">Notes<textarea name="notes" defaultValue={trip.notes ?? ""} rows={2} className="rounded-xl border bg-background px-3 py-2" /></label>
          <button type="submit" data-variant="primary" className="h-12 rounded-2xl text-base font-semibold text-white" style={{ background: GREEN }}>Save</button>
        </form>
        <form action={deleteTrip} className="mt-2">
          <input type="hidden" name="id" value={trip.id} />
          {confirm ? (
            <div className="rounded-2xl bg-destructive/10 p-3 text-sm">
              <p className="m-0 mb-2 font-medium text-destructive">Delete this shop and all its items? This can't be undone.</p>
              <div className="flex gap-2">
                <button type="button" data-variant="outline" onClick={() => setConfirm(false)} className="h-10 flex-1 rounded-xl border bg-background">Keep it</button>
                <button type="submit" className="danger h-10 flex-1 rounded-xl">Yes, delete</button>
              </div>
            </div>
          ) : (
            <button type="button" data-variant="ghost" onClick={() => setConfirm(true)} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-sm font-medium text-destructive"><Trash2 className="size-4" /> Delete this shop</button>
          )}
        </form>
      </DrawerContent>
    </Drawer>
  );
}
