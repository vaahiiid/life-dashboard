"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import confetti from "canvas-confetti";
import { toast, Toaster } from "sonner";
import { Camera, Check, ChevronDown, ChevronRight, ImageUp, Keyboard, Plus, Scale, ScanLine, Target, Trash2 } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { addListItems, addTrip, clearListItems, setGroceryBudget, setListDone, updateListItem, type ListItem } from "@/app/shopping/actions";
import { AISLE_ORDER, CATEGORIES, emojiFor, guessCategory, itemKey, shopColour } from "@/lib/shopping";
import { addDays } from "@/lib/dates";
import { cn } from "@/lib/utils";

export type Suggestion = { name: string; category: string; unit: number };
export type TripCard = { id: string; shop: string; day: string; items: number; total: number };

type Props = {
  today: string;
  weekly: { start: string; total: number }[];
  usual: number;
  budget: number | null;
  list: ListItem[];
  listReady: boolean;
  suggestions: Suggestion[];
  trips: TripCard[];
  month: [string, number][];
  shops: string[];
};

const GREEN = "#12b76a";
const TEAL = "#0e9384";
const AMBER = "#f79009";
const RED = "#f04438";

const money = (n: number) => `£${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const money0 = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

/** "milk, 6 eggs, bread x2" -> three items with a guessed aisle and amount. */
function parseQuick(text: string) {
  return text
    .split(/[,\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      let qty: string | null = null;
      let name = s;
      const lead = s.match(/^(\d+(?:\.\d+)?\s*(?:x|kg|g|l|ml|pack|packs|tins?|bottles?)?)\s+(.+)$/i);
      const tail = s.match(/^(.+?)\s+(?:x\s*(\d+)|(\d+)\s*x)$/i);
      if (lead) { qty = lead[1].replace(/\s*x$/i, ""); name = lead[2]; }
      else if (tail) { name = tail[1]; qty = tail[2] ?? tail[3]; }
      name = name.charAt(0).toUpperCase() + name.slice(1);
      return { name, qty, category: guessCategory(name) };
    });
}

export function GroceryBoard(p: Props) {
  const router = useRouter();
  const [list, setList] = useState(p.list);
  useEffect(() => setList(p.list), [p.list]);
  const [, start] = useTransition();
  const [quick, setQuick] = useState("");
  const [scanOpen, setScanOpen] = useState(false);
  const [typeOpen, setTypeOpen] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [editing, setEditing] = useState<ListItem | null>(null);
  const [showBasket, setShowBasket] = useState(false);
  const [moreTrips, setMoreTrips] = useState(false);

  const week = p.weekly[p.weekly.length - 1];
  const last = p.weekly[p.weekly.length - 2];
  const spent = week.total;
  const target = p.budget ?? (p.usual > 0 ? p.usual : null);
  const pct = target ? Math.min(100, (spent / target) * 100) : 0;
  const over = target != null && spent > target;
  const max = Math.max(1, ...p.weekly.map((w) => w.total), p.budget ?? 0);

  const priceOf = useMemo(() => {
    const m = new Map(p.suggestions.map((s) => [itemKey(s.name), s.unit]));
    return (name: string) => {
      const k = itemKey(name);
      if (m.has(k)) return m.get(k)!;
      for (const [key, unit] of m) if (key.includes(k) && k.length > 2) return unit;
      return null;
    };
  }, [p.suggestions]);

  const toBuy = list.filter((i) => !i.done);
  const basket = list.filter((i) => i.done);
  const qtyNum = (q: string | null) => { const n = Number(q?.match(/^\d+(\.\d+)?$/)?.[0]); return Number.isFinite(n) && n > 0 ? n : 1; };
  const estimate = toBuy.reduce((a, i) => a + (priceOf(i.name) ?? 0) * qtyNum(i.qty), 0);
  const groups = AISLE_ORDER.map((c) => [c, toBuy.filter((i) => (CATEGORIES.includes(i.category) ? i.category : "Other") === c)] as const).filter(([, l]) => l.length);
  const onList = new Set(list.map((i) => itemKey(i.name)));
  const again = p.suggestions.filter((s) => !onList.has(itemKey(s.name))).slice(0, 14);

  function add(entries: { name: string; category: string; qty?: string | null }[]) {
    if (!entries.length) return;
    const temp = entries.map((e, k) => ({ id: `tmp-${Date.now()}-${k}`, name: e.name, category: e.category, qty: e.qty ?? null, done: false }));
    setList((l) => [...l, ...temp]);
    navigator.vibrate?.(10);
    start(async () => {
      const r = await addListItems(entries);
      if ("error" in r && r.error) { toast.error(r.error); setList((l) => l.filter((x) => !temp.some((t) => t.id === x.id))); return; }
      setList((l) => [...l.filter((x) => !temp.some((t) => t.id === x.id)), ...r.items]);
    });
  }

  function tick(i: ListItem, done: boolean) {
    if (i.id.startsWith("tmp-")) return;
    setList((l) => l.map((x) => (x.id === i.id ? { ...x, done } : x)));
    navigator.vibrate?.(done ? 20 : 8);
    start(() => setListDone([i.id], done));
    if (done && toBuy.length === 1) {
      confetti({ particleCount: 90, spread: 70, origin: { y: 0.4 }, colors: [GREEN, TEAL, AMBER, "#465fff"] });
      toast.success("Everything's in the basket!");
    }
  }

  function clearBasket() {
    const ids = basket.map((i) => i.id).filter((id) => !id.startsWith("tmp-"));
    setList((l) => l.filter((x) => !x.done));
    start(() => clearListItems(ids));
    toast(`Cleared ${ids.length} item${ids.length === 1 ? "" : "s"} from the basket`);
  }

  const cats = p.month;
  const monthTotal = cats.reduce((a, [, v]) => a + v, 0);
  const catColours = [GREEN, "#465fff", AMBER, "#0ba5ec", "#ee46bc", TEAL, "#7a5af8", RED, "#66c61c", "#98a2b3", "#f63d68", "#6172f3", "#d0d5dd"];

  return (
    <>
    <Toaster position="top-center" richColors />
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start">

      {/* ---------- Left column: week + list ---------- */}
      <div className="flex min-w-0 flex-col gap-4">
        {/* This week */}
        <section className="overflow-hidden rounded-3xl p-5 text-white shadow-sm" style={{ background: `linear-gradient(135deg, ${GREEN}, ${TEAL})` }}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm opacity-90">This week · {fmt(week.start, { day: "numeric", month: "short" })} – {fmt(addDays(week.start, 6), { day: "numeric", month: "short" })}</div>
              <div className="mt-1 text-4xl font-bold tracking-tight">{money(spent)}</div>
            </div>
            <button type="button" data-variant="ghost" onClick={() => setBudgetOpen(true)} className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 text-sm font-medium text-white hover:bg-white/30">
              <Target className="size-4" /> {p.budget ? `Budget ${money0(p.budget)}` : "Set budget"}
            </button>
          </div>

          {target != null && (
            <>
              <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-white/25">
                <motion.div className="h-full rounded-full" style={{ background: over ? "#fecdca" : "white" }} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
              </div>
              <div className="mt-2 text-sm font-medium">
                {over ? `${money(spent - target)} over ${p.budget ? "your budget" : "your usual week"}` : `${money(target - spent)} left ${p.budget ? "in your budget" : "before your usual week"}`}
              </div>
            </>
          )}

          {/* 8-week bars */}
          <div className="mt-4 flex h-24 items-end gap-1.5" aria-label="Spend in the last 8 weeks">
            {p.weekly.map((w, k) => {
              const now = k === p.weekly.length - 1;
              return (
                <div key={w.start} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                  <span className={cn("text-[10px] leading-none", now ? "font-semibold" : "opacity-80")}>{w.total ? money0(w.total) : ""}</span>
                  <motion.div
                    className="w-full rounded-md"
                    style={{ background: now ? "white" : "rgba(255,255,255,.38)" }}
                    initial={{ height: 0 }}
                    animate={{ height: `${Math.max(w.total ? 6 : 2, (w.total / max) * 64)}px` }}
                    transition={{ delay: k * 0.03, type: "spring", stiffness: 140, damping: 18 }}
                  />
                  <span className="text-[10px] leading-none opacity-80">{now ? "Now" : fmt(w.start, { day: "numeric", month: "short" }).replace(" ", "\u00a0")}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-2xl bg-white/15 px-3 py-2"><div className="opacity-85">Last week</div><div className="font-semibold">{money(last.total)}</div></div>
            <div className="rounded-2xl bg-white/15 px-3 py-2"><div className="opacity-85">Usual week</div><div className="font-semibold">{p.usual ? money(p.usual) : "–"}</div></div>
          </div>
        </section>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" data-variant="primary" onClick={() => setScanOpen(true)} className="flex h-auto flex-col items-start gap-1 rounded-2xl p-4 text-left text-white shadow-sm active:scale-[.98]" style={{ background: "#101828" }}>
            <ScanLine className="size-6" />
            <span className="text-base font-semibold">Scan receipt</span>
            <span className="text-xs opacity-75">Photo or PDF</span>
          </button>
          <button type="button" data-variant="outline" onClick={() => setTypeOpen(true)} className="flex h-auto flex-col items-start gap-1 rounded-2xl border bg-card p-4 text-left shadow-sm active:scale-[.98]">
            <Keyboard className="size-6" style={{ color: TEAL }} />
            <span className="text-base font-semibold">Type a shop</span>
            <span className="text-xs text-muted-foreground">Shop, date, total</span>
          </button>
        </div>

        {/* Shopping list */}
        <section className="rounded-3xl border bg-card p-4 shadow-sm sm:p-5">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="m-0 text-lg font-semibold">To buy</h2>
            <span className="text-sm text-muted-foreground">
              {toBuy.length ? `${toBuy.length} item${toBuy.length === 1 ? "" : "s"}${estimate ? ` · about ${money(estimate)}` : ""}` : "List is empty"}
            </span>
          </div>

          {!p.listReady ? (
            <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">The shopping list is being set up. Try again in a minute.</p>
          ) : (
            <>
              <form
                className="mt-3 flex gap-2"
                onSubmit={(e) => { e.preventDefault(); add(parseQuick(quick)); setQuick(""); }}
              >
                <input value={quick} onChange={(e) => setQuick(e.target.value)} placeholder="Add items, e.g. milk, 6 eggs, bread" enterKeyHint="done" className="h-11 min-w-0 flex-1 rounded-xl border bg-background px-3" aria-label="Add to list" />
                <button type="submit" data-variant="primary" aria-label="Add" disabled={!quick.trim()} className="flex size-11 shrink-0 items-center justify-center rounded-xl text-white disabled:opacity-40" style={{ background: GREEN }}><Plus className="size-5" /></button>
              </form>

              {again.length > 0 && (
                <div className="mt-3">
                  <div className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">Buy again</div>
                  <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
                    {again.map((s) => (
                      <button key={s.name} type="button" data-variant="outline" onClick={() => add([{ name: s.name, category: s.category }])} className="inline-flex shrink-0 items-center gap-1.5 rounded-full border bg-background px-3 py-1.5 text-sm active:scale-95">
                        <span>{emojiFor(s.category)}</span>{s.name}<Plus className="size-3.5 text-muted-foreground" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-2">
                <AnimatePresence initial={false}>
                  {groups.map(([cat, items]) => (
                    <motion.div key={cat} layout className="mt-3">
                      <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><span className="text-base">{emojiFor(cat)}</span>{cat}</div>
                      <ul className="m-0 list-none divide-y rounded-2xl border p-0">
                        {items.map((i) => {
                          const unit = priceOf(i.name);
                          return (
                            <motion.li key={i.id} layout initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40 }} className="flex items-center gap-3 px-3 py-2.5">
                              <button type="button" data-variant="ghost" aria-label={`Got ${i.name}`} onClick={() => tick(i, true)} className="flex size-7 shrink-0 items-center justify-center rounded-full border-2 border-muted-foreground/40 hover:border-[--g]" style={{ ["--g" as string]: GREEN }} />
                              <button type="button" data-variant="ghost" onClick={() => setEditing(i)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                                <span className="truncate font-medium">{i.name}</span>
                                {i.qty && <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-medium">{i.qty}</span>}
                              </button>
                              {unit != null && <span className="shrink-0 text-sm text-muted-foreground">~{money(unit * qtyNum(i.qty))}</span>}
                            </motion.li>
                          );
                        })}
                      </ul>
                    </motion.div>
                  ))}
                </AnimatePresence>
                {toBuy.length === 0 && basket.length === 0 && (
                  <p className="mt-4 text-center text-sm text-muted-foreground">Type what you need above, or tap something you bought before. When you scan the receipt, the things you bought are ticked off for you.</p>
                )}
              </div>

              {basket.length > 0 && (
                <div className="mt-4 rounded-2xl bg-muted/50 p-3">
                  <div className="flex items-center justify-between">
                    <button type="button" data-variant="ghost" onClick={() => setShowBasket((v) => !v)} className="inline-flex items-center gap-1.5 text-sm font-semibold">
                      <ChevronDown className={cn("size-4 transition-transform", !showBasket && "-rotate-90")} /> In the basket ({basket.length})
                    </button>
                    <button type="button" data-variant="ghost" onClick={clearBasket} className="rounded-full px-3 py-1 text-sm font-medium" style={{ color: TEAL }}>Clear</button>
                  </div>
                  {showBasket && (
                    <ul className="m-0 mt-2 list-none p-0">
                      {basket.map((i) => (
                        <li key={i.id} className="flex items-center gap-3 py-1.5">
                          <button type="button" data-variant="ghost" aria-label={`Put ${i.name} back on the list`} onClick={() => tick(i, false)} className="flex size-7 shrink-0 items-center justify-center rounded-full text-white" style={{ background: GREEN }}><Check className="size-4" /></button>
                          <span className="truncate text-muted-foreground line-through">{i.name}{i.qty ? ` · ${i.qty}` : ""}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* ---------- Right column: shops + types ---------- */}
      <div className="flex min-w-0 flex-col gap-4">
        <section className="rounded-3xl border bg-card p-4 shadow-sm sm:p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="m-0 text-lg font-semibold">Recent shops</h2>
            <Link href="/shopping/compare" className="inline-flex items-center gap-1 text-sm font-medium no-underline" style={{ color: TEAL }}><Scale className="size-4" /> Compare prices</Link>
          </div>
          {p.trips.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">No shops yet. Scan your next receipt and it shows here with every item and price.</p>
          ) : (
            <ul className="m-0 mt-2 list-none p-0">
              {(moreTrips ? p.trips : p.trips.slice(0, 6)).map((t) => (
                <li key={t.id}>
                  <Link href={`/shopping/${t.id}`} className="-mx-2 flex items-center gap-3 rounded-2xl px-2 py-2.5 text-foreground no-underline hover:bg-muted/60">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-full text-base font-bold text-white" style={{ background: shopColour(t.shop) }}>{t.shop.trim().charAt(0).toUpperCase()}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{t.shop}</span>
                      <span className="block text-sm text-muted-foreground">{t.day === p.today ? "Today" : t.day === addDays(p.today, -1) ? "Yesterday" : fmt(t.day, { weekday: "short", day: "numeric", month: "short" })} · {t.items ? `${t.items} item${t.items === 1 ? "" : "s"}` : "total only"}</span>
                    </span>
                    <span className="font-semibold">{money(t.total)}</span>
                    <ChevronRight className="size-4 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {p.trips.length > 6 && (
            <button type="button" data-variant="ghost" onClick={() => setMoreTrips((v) => !v)} className="mt-1 w-full rounded-xl py-2 text-sm font-medium text-muted-foreground hover:bg-muted/60">{moreTrips ? "Show fewer" : `Show all ${p.trips.length}`}</button>
          )}
        </section>

        {cats.length > 0 && (
          <section className="rounded-3xl border bg-card p-4 shadow-sm sm:p-5">
            <div className="flex items-baseline justify-between">
              <h2 className="m-0 text-lg font-semibold">{fmt(`${p.today.slice(0, 7)}-01`, { month: "long" })} by type</h2>
              <span className="font-semibold">{money(monthTotal)}</span>
            </div>
            <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full">
              {cats.map(([c, v], k) => <div key={c} style={{ width: `${(v / monthTotal) * 100}%`, background: catColours[k % catColours.length] }} title={c} />)}
            </div>
            <ul className="m-0 mt-3 grid list-none gap-2 p-0">
              {cats.map(([c, v], k) => (
                <li key={c} className="flex items-center gap-3 text-sm">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: catColours[k % catColours.length] }} />
                  <span className="text-base">{emojiFor(c)}</span>
                  <span className="flex-1">{c}</span>
                  <span className="text-muted-foreground">{Math.round((v / monthTotal) * 100)}%</span>
                  <span className="w-20 text-right font-medium">{money(v)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <ScanSheet open={scanOpen} onOpenChange={setScanOpen} onDone={(id, n, ticked, saved) => router.push(`/shopping/${id}?scanned=${n}&ticked=${ticked}&saved=${saved}`)} onType={() => { setScanOpen(false); setTypeOpen(true); }} />
      <TypeShopSheet open={typeOpen} onOpenChange={setTypeOpen} today={p.today} shops={p.shops} />
      <BudgetSheet open={budgetOpen} onOpenChange={setBudgetOpen} budget={p.budget} usual={p.usual} />
      <EditListSheet
        item={editing}
        onClose={() => setEditing(null)}
        onSave={(i) => { setList((l) => l.map((x) => (x.id === i.id ? i : x))); start(() => updateListItem(i.id, i)); setEditing(null); }}
        onRemove={(i) => { setList((l) => l.filter((x) => x.id !== i.id)); start(() => clearListItems([i.id])); setEditing(null); toast(`Removed ${i.name}`); }}
      />
    </div>
    </>
  );
}

/* ---------------- Scan a receipt ---------------- */

/** Shrinks a photo on the phone so it uploads fast. The photo itself is not kept. */
async function shrink(file: File): Promise<Blob> {
  if (file.type === "application/pdf") return file;
  try {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("shrink"))), "image/jpeg", 0.85));
  } catch {
    if (/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
    throw new Error("This photo format can't be opened here. Take a new photo, or use JPG/PNG.");
  }
}

const STEPS = ["Sending your photo…", "Finding the shop and date…", "Reading every item…", "Finding every discount…", "Checking it adds up to the total…"];

function ScanSheet({ open, onOpenChange, onDone, onType }: { open: boolean; onOpenChange: (v: boolean) => void; onDone: (id: string, n: number, ticked: number, saved: number) => void; onType: () => void }) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<{ text: string; code?: string } | null>(null);

  useEffect(() => {
    if (!busy) return;
    setStep(0);
    const t = setInterval(() => setStep((s) => Math.min(STEPS.length - 1, s + 1)), 6000);
    return () => clearInterval(t);
  }, [busy]);

  async function send(files: File[]) {
    if (!files.length) return;
    if (files.length > 4) { setError({ text: "Pick up to 4 photos for one receipt." }); return; }
    setBusy(true);
    setError(null);
    try {
      const body = new FormData();
      for (const f of files) {
        const b = await shrink(f);
        body.append("photo", b, f.type === "application/pdf" ? "receipt.pdf" : "receipt.jpg");
      }
      const res = await fetch("/api/receipt", { method: "POST", body });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.id) { setError({ text: json.error ?? "Could not read that receipt. Try a clearer photo, or type it in.", code: json.code }); setBusy(false); return; }
      navigator.vibrate?.([20, 40, 20]);
      onDone(json.id, json.items ?? 0, json.ticked ?? 0, json.saved ?? 0);
    } catch (err) {
      setError({ text: (err as Error).message || "Could not send the photo. Check your connection and try again." });
      setBusy(false);
    }
  }

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; send(files); };

  return (
    <Drawer open={open} onOpenChange={(v) => { if (!busy) { onOpenChange(v); if (!v) setError(null); } }}>
      <DrawerContent>
        <DrawerTitle className="text-xl font-semibold">Scan a receipt</DrawerTitle>
        <DrawerDescription className="mt-1 text-sm text-muted-foreground">The app reads the shop, date, every item and price. You can fix anything after. The photo is not saved.</DrawerDescription>

        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
        <input ref={gallery} type="file" accept="image/*,application/pdf" multiple hidden onChange={pick} />

        {busy ? (
          <div className="my-6 flex flex-col items-center gap-4">
            <div className="relative h-40 w-28 overflow-hidden rounded-lg border bg-white shadow-sm">
              {Array.from({ length: 9 }).map((_, k) => (
                <div key={k} className="mx-3 mt-3 flex justify-between gap-2"><div className="h-1.5 rounded bg-muted" style={{ width: `${40 + ((k * 23) % 40)}%` }} /><div className="h-1.5 w-4 rounded bg-muted" /></div>
              ))}
              <motion.div className="absolute inset-x-0 h-8" style={{ background: `linear-gradient(180deg, transparent, ${GREEN}55, transparent)` }} animate={{ top: ["-20%", "100%"] }} transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }} />
            </div>
            <AnimatePresence mode="wait">
              <motion.p key={step} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="m-0 text-base font-medium">{STEPS[step]}</motion.p>
            </AnimatePresence>
            <p className="m-0 text-sm text-muted-foreground">This takes about 20–40 seconds.</p>
          </div>
        ) : (
          <div className="mt-5 grid gap-3">
            <button type="button" data-variant="primary" onClick={() => camera.current?.click()} className="flex h-14 items-center justify-center gap-2 rounded-2xl text-base font-semibold text-white" style={{ background: GREEN }}>
              <Camera className="size-5" /> Take a photo
            </button>
            <button type="button" data-variant="outline" onClick={() => gallery.current?.click()} className="flex h-14 items-center justify-center gap-2 rounded-2xl border bg-background text-base font-semibold">
              <ImageUp className="size-5" /> Choose photos or a PDF
            </button>
            <ul className="m-0 mt-1 grid list-none gap-1.5 p-0 text-sm text-muted-foreground">
              <li>💡 Lay the receipt flat in good light, the whole width in the photo.</li>
              <li>📏 Long receipt? Take 2–4 photos top to bottom and choose them together.</li>
              <li>📧 E-receipt from Tesco, Sainsbury&apos;s etc.? Save it as a PDF or screenshot and choose it.</li>
            </ul>
          </div>
        )}

        {error && (
          <div role="alert" className="mt-4 rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            <p className="m-0 font-medium">{error.text}</p>
            {(error.code === "no_key" || error.code === "bad_key" || error.code === "no_credit") && (
              <p className="m-0 mt-1 text-destructive/80">Receipt reading needs an AI key in the app&apos;s settings on Vercel. Until then, type the shop in.</p>
            )}
            <button type="button" data-variant="ghost" onClick={onType} className="mt-2 rounded-full bg-white px-3 py-1 text-sm font-medium text-foreground">Type it in instead</button>
          </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}

/* ---------------- Type a shop ---------------- */

function TypeShopSheet({ open, onOpenChange, today, shops }: { open: boolean; onOpenChange: (v: boolean) => void; today: string; shops: string[] }) {
  const [shop, setShop] = useState("");
  const [day, setDay] = useState(today);
  const [pending, setPending] = useState(false);
  const quickShops = shops.length ? shops : ["Tesco", "Aldi", "Lidl", "Sainsbury's", "Asda"];
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerTitle className="text-xl font-semibold">Type a shop</DrawerTitle>
        <DrawerDescription className="mt-1 text-sm text-muted-foreground">Add the shop and total now. You can list the items on the next screen, or leave it as a total.</DrawerDescription>
        <form action={addTrip} onSubmit={() => setPending(true)} className="mt-4 grid gap-4">
          <div>
            <div className="mb-2 text-sm font-medium">Where?</div>
            <div className="flex flex-wrap gap-2">
              {quickShops.map((s) => (
                <button key={s} type="button" data-variant="outline" onClick={() => setShop(s)} className={cn("inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm", shop === s && "border-transparent text-white")} style={shop === s ? { background: shopColour(s) } : undefined}>
                  <span className="size-2.5 rounded-full" style={{ background: shopColour(s) }} />{s}
                </button>
              ))}
            </div>
            <input name="shop" value={shop} onChange={(e) => setShop(e.target.value)} placeholder="Or type a shop" required className="mt-2 h-11 w-full rounded-xl border bg-background px-3" />
          </div>
          <div>
            <div className="mb-2 text-sm font-medium">When?</div>
            <div className="flex flex-wrap gap-2">
              {[["Today", today], ["Yesterday", addDays(today, -1)]].map(([label, d]) => (
                <button key={d} type="button" data-variant="outline" onClick={() => setDay(d)} className={cn("rounded-full border px-3 py-1.5 text-sm", day === d && "border-transparent text-white")} style={day === d ? { background: TEAL } : undefined}>{label}</button>
              ))}
              <input type="date" name="day" value={day} max={today} onChange={(e) => setDay(e.target.value)} className="h-9 rounded-full border bg-background px-3 text-sm" />
            </div>
          </div>
          <label className="grid gap-2 text-sm font-medium">
            Total paid (optional)
            <div className="flex h-12 items-center rounded-xl border bg-background px-3 text-lg"><span className="text-muted-foreground">£</span><input name="receipt_total" inputMode="decimal" placeholder="0.00" className="h-full min-w-0 flex-1 border-0 bg-transparent px-1 outline-none" /></div>
          </label>
          <button type="submit" data-variant="primary" disabled={pending || !shop.trim()} className="h-12 rounded-2xl text-base font-semibold text-white disabled:opacity-50" style={{ background: GREEN }}>{pending ? "Saving…" : "Save and list items"}</button>
        </form>
      </DrawerContent>
    </Drawer>
  );
}

/* ---------------- Weekly budget ---------------- */

function BudgetSheet({ open, onOpenChange, budget, usual }: { open: boolean; onOpenChange: (v: boolean) => void; budget: number | null; usual: number }) {
  const [v, setV] = useState(budget ? String(budget) : "");
  const [, start] = useTransition();
  useEffect(() => { if (open) setV(budget ? String(budget) : ""); }, [open, budget]);
  const presets = [60, 80, 100, 120, 150];
  function save(amount: number | null) {
    start(async () => { await setGroceryBudget(amount); toast.success(amount ? `Weekly budget set to ${money0(amount)}` : "Budget removed"); });
    onOpenChange(false);
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerTitle className="text-xl font-semibold">Weekly grocery budget</DrawerTitle>
        <DrawerDescription className="mt-1 text-sm text-muted-foreground">How much you want to spend on groceries each week (Monday to Sunday).{usual ? ` Your usual week is ${money(usual)}.` : ""}</DrawerDescription>
        <div className="mt-4 flex h-14 items-center rounded-2xl border bg-background px-4 text-2xl font-semibold">
          <span className="text-muted-foreground">£</span>
          <input value={v} onChange={(e) => setV(e.target.value)} inputMode="decimal" placeholder="0" aria-label="Budget per week" className="h-full min-w-0 flex-1 border-0 bg-transparent px-1 outline-none" />
          <span className="text-base font-normal text-muted-foreground">a week</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {usual > 0 && <button type="button" data-variant="outline" onClick={() => setV(String(Math.round(usual)))} className="rounded-full border px-3 py-1.5 text-sm">Usual ({money0(usual)})</button>}
          {presets.map((n) => <button key={n} type="button" data-variant="outline" onClick={() => setV(String(n))} className="rounded-full border px-3 py-1.5 text-sm">{money0(n)}</button>)}
        </div>
        <button type="button" data-variant="primary" onClick={() => save(Number(v) || null)} disabled={!(Number(v) > 0)} className="mt-5 h-12 w-full rounded-2xl text-base font-semibold text-white disabled:opacity-50" style={{ background: GREEN }}>Save budget</button>
        {budget && <button type="button" data-variant="ghost" onClick={() => save(null)} className="mt-2 h-11 w-full rounded-2xl text-sm font-medium text-muted-foreground">No budget</button>}
      </DrawerContent>
    </Drawer>
  );
}

/* ---------------- Edit a list item ---------------- */

function EditListSheet({ item, onClose, onSave, onRemove }: { item: ListItem | null; onClose: () => void; onSave: (i: ListItem) => void; onRemove: (i: ListItem) => void }) {
  const [draft, setDraft] = useState<ListItem | null>(item);
  useEffect(() => { if (item) setDraft(item); }, [item]);
  return (
    <Drawer open={!!item} onOpenChange={(v) => !v && onClose()}>
      <DrawerContent>
        <DrawerTitle className="text-xl font-semibold">Edit item</DrawerTitle>
        <DrawerDescription className="sr-only">Change the name, amount or aisle</DrawerDescription>
        {draft && (
          <div className="mt-3 grid gap-4">
            <label className="grid gap-1.5 text-sm font-medium">Item<input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="h-11 rounded-xl border bg-background px-3" /></label>
            <label className="grid gap-1.5 text-sm font-medium">How many / how much<input value={draft.qty ?? ""} onChange={(e) => setDraft({ ...draft, qty: e.target.value || null })} placeholder="e.g. 2, 1 kg, big pack" className="h-11 rounded-xl border bg-background px-3" /></label>
            <div>
              <div className="mb-2 text-sm font-medium">Aisle</div>
              <div className="flex flex-wrap gap-2">
                {AISLE_ORDER.map((c) => (
                  <button key={c} type="button" data-variant="outline" onClick={() => setDraft({ ...draft, category: c })} className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm", draft.category === c && "border-transparent text-white")} style={draft.category === c ? { background: TEAL } : undefined}>
                    {emojiFor(c)} {c}
                  </button>
                ))}
              </div>
            </div>
            <button type="button" data-variant="primary" onClick={() => onSave(draft)} disabled={!draft.name.trim()} className="h-12 rounded-2xl text-base font-semibold text-white disabled:opacity-50" style={{ background: GREEN }}>Save</button>
            <button type="button" data-variant="ghost" onClick={() => onRemove(draft)} className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl text-sm font-medium text-destructive"><Trash2 className="size-4" /> Remove from list</button>
          </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}

