"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { toast, Toaster } from "sonner";
import { AlertTriangle, ArrowLeft, BadgePercent, CheckCircle2, Minus, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { deleteTrip, removeTripItem, saveTripItem, updateTrip } from "@/app/shopping/actions";
import { AISLE_ORDER, emojiFor, guessCategory, shopColour } from "@/lib/shopping";
import { cn } from "@/lib/utils";

export type TripItem = { id: string; name: string; category: string; qty: number; price: number; discount: number; discount_label: string | null; kind: string };
type Trip = { id: string; shop: string; day: string; receipt_total: number | null; notes: string | null };

const GREEN = "#12b76a";
const TEAL = "#0e9384";
const money = (n: number) => `£${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmt = (d: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

export function TripView({ trip, items: initial, scanned, ticked, saved: scanSaved }: { trip: Trip; items: TripItem[]; scanned: number | null; ticked: number; saved: number }) {
  const [items, setItems] = useState(initial);
  useEffect(() => setItems(initial), [initial]);
  const [editing, setEditing] = useState<TripItem | "new" | "new-discount" | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [, start] = useTransition();

  useEffect(() => {
    if (scanned == null) return;
    window.history.replaceState(null, "", `/shopping/${trip.id}`);
  }, [scanned, trip.id]);

  const lines = items.filter((i) => i.kind !== "discount");
  const extras = items.filter((i) => i.kind === "discount");
  const sum = items.reduce((a, i) => a + i.price, 0); // net: items after their savings, minus receipt-wide savings
  const before = lines.reduce((a, i) => a + i.price + i.discount, 0);
  const saved = lines.reduce((a, i) => a + i.discount, 0) - extras.reduce((a, i) => a + i.price, 0);
  const total = trip.receipt_total != null && trip.receipt_total > 0 ? trip.receipt_total : sum;
  const diff = trip.receipt_total != null && items.length ? trip.receipt_total - sum : 0;
  const matches = trip.receipt_total != null && items.length > 0 && Math.abs(diff) < 0.01;
  const groups = AISLE_ORDER
    .map((c) => [c, lines.filter((i) => (AISLE_ORDER.includes(i.category) ? i.category : "Other") === c)] as const)
    .filter(([, l]) => l.length);

  function save(i: Omit<TripItem, "id" | "kind"> & { id?: string; kind: "item" | "discount" }) {
    setEditing(null);
    start(async () => {
      const r = await saveTripItem(trip.id, i);
      if ("error" in r && r.error) { toast.error(r.error); return; }
      if (r.item) {
        const row = { ...r.item, qty: Number(r.item.qty), price: Number(r.item.price), discount: Number(r.item.discount ?? 0) };
        setItems((l) => (i.id ? l.map((x) => (x.id === i.id ? row : x)) : [...l, row]));
        toast.success(i.id ? "Saved" : `Added ${row.name}`);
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
            <div className="font-semibold">Read {scanned} item{scanned === 1 ? "" : "s"} from your receipt{scanSaved >= 0.01 ? `, with ${money(scanSaved)} of savings` : ""}.</div>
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
        <div className="mt-4 border-t border-dashed pt-4">
          {saved >= 0.01 && (
            <div className="mb-2 grid gap-1 text-sm">
              <div className="flex justify-between text-muted-foreground"><span>Before savings</span><span className="tabular-nums">{money(before)}</span></div>
              <div className="flex justify-between font-semibold" style={{ color: GREEN }}><span className="inline-flex items-center gap-1.5"><BadgePercent className="size-4" /> You saved</span><span className="tabular-nums">−{money(saved)}</span></div>
            </div>
          )}
          <div className="flex items-end justify-between">
            <div className="text-sm text-muted-foreground">{lines.length} item{lines.length === 1 ? "" : "s"} · {trip.receipt_total ? "total paid" : "total"}</div>
            <div className="text-3xl font-bold tracking-tight">{money(total)}</div>
          </div>
        </div>
        {matches && <div className="mt-2 flex items-center gap-1.5 text-sm font-medium" style={{ color: GREEN }}><CheckCircle2 className="size-4" /> Matches the receipt total</div>}
        {Math.abs(diff) >= 0.01 && (
          <div className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>Items after savings add up to {money(sum)}, but the receipt says {money(trip.receipt_total!)} ({diff > 0 ? `${money(diff)} missing` : `${money(-diff)} too much`}). {diff < 0 ? "A discount is probably missing: tap an item to add its saving, or add a discount." : "An item is probably missing."}</span>
          </div>
        )}
        {trip.notes && trip.notes !== "Read from a receipt photo" && <p className="m-0 mt-3 text-sm text-muted-foreground">{trip.notes}</p>}
      </section>

      {/* Items */}
      <section className="rounded-3xl border bg-card p-4 shadow-sm sm:p-5">
        <div className="flex items-center justify-between">
          <h2 className="m-0 text-lg font-semibold">Items</h2>
          <div className="flex gap-2">
            <button type="button" data-variant="outline" onClick={() => setEditing("new-discount")} className="inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-sm font-semibold"><BadgePercent className="size-4" style={{ color: GREEN }} /> Discount</button>
            <button type="button" data-variant="primary" onClick={() => setEditing("new")} className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold text-white" style={{ background: GREEN }}><Plus className="size-4" /> Item</button>
          </div>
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
                        {i.qty !== 1 && <span className="block text-xs text-muted-foreground">{i.qty} × {money((i.price + i.discount) / i.qty)}</span>}
                        {i.discount > 0 && <span className="block text-xs font-medium" style={{ color: GREEN }}>{i.discount_label || "Saving"} −{money(i.discount)}</span>}
                      </span>
                      <span className="text-right">
                        {i.discount > 0 && <span className="block text-xs text-muted-foreground line-through tabular-nums">{money(i.price + i.discount)}</span>}
                        <span className="block font-semibold tabular-nums">{money(i.price)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
        {extras.length > 0 && (
          <div className="mt-4">
            <div className="mb-1 flex items-center justify-between text-xs font-semibold uppercase tracking-wide" style={{ color: GREEN }}>
              <span className="flex items-center gap-2"><BadgePercent className="size-4" />Receipt savings</span>
              <span>−{money(-extras.reduce((a, i) => a + i.price, 0))}</span>
            </div>
            <ul className="m-0 list-none divide-y rounded-2xl border p-0">
              {extras.map((i) => (
                <li key={i.id}>
                  <button type="button" data-variant="ghost" onClick={() => setEditing(i)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-muted/50">
                    <span className="min-w-0 flex-1 truncate font-medium">{i.name}</span>
                    <span className="font-semibold tabular-nums" style={{ color: GREEN }}>−{money(-i.price)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <ItemSheet item={editing} onClose={() => setEditing(null)} onSave={save} onRemove={remove} />
      <DetailsSheet open={detailsOpen} onOpenChange={setDetailsOpen} trip={trip} />
    </div>
  );
}

function ItemSheet({ item, onClose, onSave, onRemove }: { item: TripItem | "new" | "new-discount" | null; onClose: () => void; onSave: (i: Omit<TripItem, "id" | "kind"> & { id?: string; kind: "item" | "discount" }) => void; onRemove: (i: TripItem) => void }) {
  const [name, setName] = useState("");
  const [cat, setCat] = useState("Groceries");
  const [qty, setQty] = useState(1);
  const [price, setPrice] = useState("");
  const [saving, setSaving] = useState("");
  const [label, setLabel] = useState("");
  const [catTouched, setCatTouched] = useState(false);
  const isDiscount = item === "new-discount" || (typeof item === "object" && item?.kind === "discount");
  useEffect(() => {
    if (!item) return;
    if (item === "new" || item === "new-discount") { setName(""); setCat("Groceries"); setQty(1); setPrice(""); setSaving(""); setLabel(""); setCatTouched(false); }
    else if (item.kind === "discount") { setName(item.name); setPrice(Math.abs(item.price).toFixed(2)); }
    else { setName(item.name); setCat(item.category); setQty(item.qty); setPrice((item.price + item.discount).toFixed(2)); setSaving(item.discount ? item.discount.toFixed(2) : ""); setLabel(item.discount_label ?? ""); setCatTouched(true); }
  }, [item]);
  const isNew = item === "new" || item === "new-discount";
  const p = Number(price);
  const sv = Number(saving) || 0;
  const valid = name.trim() && price.trim() !== "" && p >= 0 && sv >= 0 && sv <= p;
  return (
    <Drawer open={!!item} onOpenChange={(v) => !v && onClose()}>
      <DrawerContent>
        <DrawerTitle className="text-xl font-semibold">{isDiscount ? (isNew ? "Add a discount" : "Edit discount") : isNew ? "Add an item" : "Edit item"}</DrawerTitle>
        <DrawerDescription className="sr-only">Name, type, quantity, price and saving</DrawerDescription>
        {isDiscount ? (
          <div className="mt-3 grid gap-4">
            <p className="m-0 text-sm text-muted-foreground">A saving for the whole receipt, like a coupon or money-off voucher. For a saving on one item, tap that item instead.</p>
            <label className="grid gap-1.5 text-sm font-medium">What was it
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. £5 off £40 coupon" className="h-11 rounded-xl border bg-background px-3" />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">Amount saved
              <div className="flex h-11 items-center rounded-xl border bg-background px-3"><span className="text-muted-foreground">−£</span><input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="0.00" className="h-full w-full min-w-0 flex-1 border-0 bg-transparent px-1 outline-none" /></div>
            </label>
            <button type="button" data-variant="primary" disabled={!name.trim() || !(p > 0)} onClick={() => onSave({ id: isNew ? undefined : (item as TripItem).id, name, category: "Other", qty: 1, price: p, discount: 0, discount_label: null, kind: "discount" })} className="h-12 rounded-2xl text-base font-semibold text-white disabled:opacity-50" style={{ background: GREEN }}>{isNew ? "Add discount" : "Save"}</button>
            {!isNew && item && typeof item === "object" && <button type="button" data-variant="ghost" onClick={() => onRemove(item)} className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl text-sm font-medium text-destructive"><Trash2 className="size-4" /> Remove this discount</button>}
          </div>
        ) : (
          <div className="mt-3 grid gap-4">
            <label className="grid gap-1.5 text-sm font-medium">Item
              <input value={name} onChange={(e) => { setName(e.target.value); if (!catTouched) setCat(guessCategory(e.target.value)); }} placeholder="e.g. Semi skimmed milk 2L" className="h-11 rounded-xl border bg-background px-3" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid min-w-0 gap-1.5 text-sm font-medium">How many
                <div className="flex h-11 items-center justify-between rounded-xl border bg-background px-1">
                  <button type="button" data-variant="ghost" aria-label="One less" onClick={() => setQty((q) => Math.max(1, Math.round((q - 1) * 1000) / 1000))} className="flex size-9 items-center justify-center rounded-lg"><Minus className="size-4" /></button>
                  <span className="font-semibold tabular-nums">{qty}</span>
                  <button type="button" data-variant="ghost" aria-label="One more" onClick={() => setQty((q) => Math.round((q + 1) * 1000) / 1000)} className="flex size-9 items-center justify-center rounded-lg"><Plus className="size-4" /></button>
                </div>
              </div>
              <label className="grid min-w-0 gap-1.5 text-sm font-medium">Price for the line
                <div className="flex h-11 items-center rounded-xl border bg-background px-3"><span className="text-muted-foreground">£</span><input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="0.00" className="h-full w-full min-w-0 flex-1 border-0 bg-transparent px-1 outline-none" /></div>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid min-w-0 gap-1.5 text-sm font-medium">Saving (optional)
                <div className="flex h-11 items-center rounded-xl border bg-background px-3"><span className="text-muted-foreground">−£</span><input value={saving} onChange={(e) => setSaving(e.target.value)} inputMode="decimal" placeholder="0.00" className="h-full w-full min-w-0 flex-1 border-0 bg-transparent px-1 outline-none" /></div>
              </label>
              <label className="grid min-w-0 gap-1.5 text-sm font-medium">Saving name
                <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. More Card" className="h-11 w-full min-w-0 rounded-xl border bg-background px-3" />
              </label>
            </div>
            {p > 0 && <div className="-mt-2 text-sm text-muted-foreground">Paid {money(Math.max(0, p - sv))}{qty > 1 ? ` · ${money(Math.max(0, p - sv) / qty)} each` : ""}</div>}
            <div>
              <div className="mb-2 text-sm font-medium">Type</div>
              <div className="flex flex-wrap gap-2">
                {AISLE_ORDER.map((c) => (
                  <button key={c} type="button" data-variant="outline" onClick={() => { setCat(c); setCatTouched(true); }} className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm", cat === c && "border-transparent text-white")} style={cat === c ? { background: TEAL } : undefined}>{emojiFor(c)} {c}</button>
                ))}
              </div>
            </div>
            <button type="button" data-variant="primary" disabled={!valid} onClick={() => onSave({ id: isNew ? undefined : (item as TripItem).id, name, category: cat, qty, price: p - sv, discount: sv, discount_label: label || null, kind: "item" })} className="h-12 rounded-2xl text-base font-semibold text-white disabled:opacity-50" style={{ background: GREEN }}>{isNew ? "Add" : "Save"}</button>
            {!isNew && item && typeof item === "object" && <button type="button" data-variant="ghost" onClick={() => onRemove(item)} className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl text-sm font-medium text-destructive"><Trash2 className="size-4" /> Remove this item</button>}
          </div>
        )}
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
