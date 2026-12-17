"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import confetti from "canvas-confetti";
import { toast, Toaster } from "sonner";
import { Check, ChevronLeft, ChevronRight, Plus, Repeat, ShoppingCart, Landmark } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { addFixedBill, addOneOffBill, makeFixed, setBillPaid, setBillSkipped, stopFixedBill, updateFixedBill } from "@/app/money/actions";
import { BILL_EMOJI, ordinal, type Bill, type FixedBill } from "@/lib/bills";
import { addDays, addMonths } from "@/lib/dates";
import { cn } from "@/lib/utils";

const MONEY = "#0ba5ec";
const GREEN = "#12b76a";
const RED = "#f04438";

const money = (n: number) => `£${n.toLocaleString("en-GB", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

function whenLabel(b: Bill, today: string) {
  if (b.skipped) return { text: "Skipped this month", tone: "muted" as const };
  if (!b.due_date) return { text: "No date", tone: "muted" as const };
  const day = fmt(b.due_date, { weekday: "short", day: "numeric", month: "short" });
  if (b.paid) return { text: `Paid · was due ${day}`, tone: "ok" as const };
  const n = daysBetween(today, b.due_date);
  if (n < 0) return { text: `${day} · ${-n === 1 ? "yesterday" : `${-n} days ago`} · paid?`, tone: "late" as const };
  if (n === 0) return { text: "Today · paid?", tone: "soon" as const };
  if (n === 1) return { text: `${day} · tomorrow`, tone: "soon" as const };
  if (n <= 3) return { text: `${day} · in ${n} days`, tone: "soon" as const };
  return { text: day, tone: "muted" as const };
}

type Props = {
  today: string;
  month: string; // 1st of the month on screen
  bills: Bill[];
  earlier: Bill[];
  fixed: FixedBill[];
  legacyMonthly: string[]; // ids of older "repeats monthly" items that can become fixed
  shopping: number;
  bank: { has: boolean; out: number };
  openPay: string | null;
};

export function MoneyBoard(p: Props) {
  const [bills, setBills] = useState(p.bills);
  const [earlier, setEarlier] = useState(p.earlier);
  useEffect(() => setBills(p.bills), [p.bills]);
  useEffect(() => setEarlier(p.earlier), [p.earlier]);
  const [payKey, setPayKey] = useState<string | null>(null);
  const [editing, setEditing] = useState<FixedBill | "new" | null>(null);
  const [, start] = useTransition();

  useEffect(() => {
    if (!p.openPay) return;
    const b = [...p.bills, ...p.earlier].find((x) => x.id === p.openPay);
    if (b) setPayKey(b.key);
    window.history.replaceState(null, "", `/money?month=${p.month.slice(0, 7)}`);
  }, [p.openPay]); // eslint-disable-line react-hooks/exhaustive-deps

  const fixedById = useMemo(() => new Map(p.fixed.map((f) => [f.id, f])), [p.fixed]);
  const emojiOf = (b: Bill) => b.emoji ?? (b.fixed_bill_id ? fixedById.get(b.fixed_bill_id)?.emoji : null) ?? "🧾";

  const counted = bills.filter((b) => !b.skipped);
  const total = counted.reduce((a, b) => a + b.amount_gbp, 0);
  const paid = counted.filter((b) => b.paid).reduce((a, b) => a + b.amount_gbp, 0);
  const left = total - paid;
  const paidN = counted.filter((b) => b.paid).length;
  const next = counted.filter((b) => !b.paid && b.due_date && b.due_date >= p.today).sort((a, b) => a.due_date!.localeCompare(b.due_date!))[0];
  const late = [...earlier.filter((b) => b.due_date), ...counted.filter((b) => !b.paid && b.due_date && b.due_date < p.today)];

  const isThisMonth = p.month === `${p.today.slice(0, 7)}-01`;
  const monthName = fmt(p.month, { month: "long", year: "numeric" });
  const prev = addMonths(p.month, -1).slice(0, 7);
  const nxt = addMonths(p.month, 1).slice(0, 7);

  const all = [...bills, ...earlier];
  const payBill = all.find((b) => b.key === payKey) ?? null;

  function patch(key: string, change: Partial<Bill>) {
    setBills((l) => l.map((b) => (b.key === key ? { ...b, ...change } : b)));
    setEarlier((l) => l.map((b) => (b.key === key ? { ...b, ...change } : b)));
  }
  const ref = (b: Bill) => ({ id: b.id, fixedId: b.fixed_bill_id ?? undefined, month: p.month });

  function markPaid(b: Bill, yes: boolean) {
    patch(b.key, { paid: yes, skipped: yes ? false : b.skipped });
    navigator.vibrate?.(yes ? 25 : 10);
    start(async () => {
      const r = await setBillPaid(ref(b), yes);
      if (r && "error" in r && r.error) toast.error(r.error);
    });
    if (yes) {
      const stillOpen = counted.filter((x) => x.key !== b.key && !x.paid).length;
      if (stillOpen === 0 && bills.some((x) => x.key === b.key)) {
        confetti({ particleCount: 110, spread: 75, origin: { y: 0.35 }, colors: [GREEN, MONEY, "#465fff", "#f79009"] });
        toast.success(`All of ${fmt(p.month, { month: "long" })}'s bills are paid!`);
      } else {
        toast(`Paid: ${b.name}`, { action: { label: "Undo", onClick: () => markPaid(b, false) } });
      }
    }
  }

  function skip(b: Bill, yes: boolean) {
    patch(b.key, { skipped: yes, paid: false });
    start(async () => { await setBillSkipped(ref(b), yes); });
    toast(yes ? `${b.name}: not this month` : `${b.name} is back`);
  }

  const running = p.fixed.filter((f) => !f.ended_month || f.ended_month > p.today);
  const stopped = p.fixed.filter((f) => !running.includes(f));
  const fixedTotal = running.reduce((a, f) => a + Number(f.amount_gbp), 0);

  return (
    <div className="flex flex-col gap-4">
      <Toaster position="top-center" richColors />

      {/* Month switcher */}
      <div className="flex items-center justify-between">
        <Link href={`/money?month=${prev}`} aria-label="Previous month" className="flex size-10 items-center justify-center rounded-full border text-foreground no-underline"><ChevronLeft className="size-5" /></Link>
        <div className="text-center">
          <div className="text-lg font-semibold">{monthName}</div>
          {!isThisMonth && <Link href="/money" className="text-sm">Back to this month</Link>}
        </div>
        <Link href={`/money?month=${nxt}`} aria-label="Next month" className="flex size-10 items-center justify-center rounded-full border text-foreground no-underline"><ChevronRight className="size-5" /></Link>
      </div>

      {/* Summary */}
      <section className="rounded-3xl p-5 text-white shadow-sm" style={{ background: `linear-gradient(135deg, ${MONEY}, #465fff)` }}>
        <div className="text-sm opacity-90">Bills to pay in {fmt(p.month, { month: "long" })}</div>
        <div className="mt-1 text-4xl font-bold tracking-tight">{money(total)}</div>
        <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-white/25">
          <motion.div className="h-full rounded-full bg-white" initial={{ width: 0 }} animate={{ width: `${total ? (paid / total) * 100 : 0}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
          <div><div className="opacity-80">Paid</div><div className="text-base font-semibold">{money(paid)}</div></div>
          <div><div className="opacity-80">Still to pay</div><div className="text-base font-semibold">{money(left)}</div></div>
          <div><div className="opacity-80">Bills</div><div className="text-base font-semibold">{paidN} of {counted.length} done</div></div>
        </div>
        {next && (
          <button type="button" data-variant="ghost" onClick={() => setPayKey(next.key)} className="mt-4 flex w-full items-center gap-2 rounded-2xl bg-white/15 px-3 py-2.5 text-left text-white">
            <span className="text-xl">{emojiOf(next)}</span>
            <span className="min-w-0 flex-1 truncate">Next: <strong>{next.name}</strong> · {whenLabel(next, p.today).text}</span>
            <strong>{money(next.amount_gbp)}</strong>
          </button>
        )}
        {late.length > 0 && <div className="mt-2 rounded-2xl bg-white/90 px-3 py-2 text-sm font-medium text-[#b42318]">{late.length} bill{late.length > 1 ? "s" : ""} past the date. Tap to say if paid.</div>}
      </section>

      {/* Earlier months, still open */}
      {earlier.length > 0 && (
        <section className="card" style={{ borderTopColor: RED }}>
          <h2 style={{ color: RED }}>Still open from before</h2>
          <BillList bills={earlier} today={p.today} emojiOf={emojiOf} onOpen={setPayKey} onTick={(b) => setPayKey(b.key)} />
        </section>
      )}

      {/* This month's list */}
      <section className="card">
        <div className="flex items-center justify-between">
          <h2>{isThisMonth ? "This month" : monthName}</h2>
          <button type="button" data-variant="ghost" onClick={() => setEditing("new")} className="flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold text-white" style={{ background: MONEY }}><Plus className="size-4" /> Add a bill</button>
        </div>
        {bills.length ? (
          <BillList bills={bills} today={p.today} emojiOf={emojiOf} onOpen={setPayKey} onTick={(b) => (b.paid ? markPaid(b, false) : setPayKey(b.key))} />
        ) : (
          <p className="empty">No bills yet. Add your fixed monthly bills (rent, phone, subscriptions) and they come back every month on their day.</p>
        )}
      </section>

      {/* Fixed monthly bills */}
      <section className="card">
        <h2 className="flex items-center gap-2"><Repeat className="size-4" /> Every month</h2>
        <p className="meta" style={{ whiteSpace: "normal", marginTop: 0 }}>
          {running.length ? `${running.length} fixed bill${running.length > 1 ? "s" : ""}, ${money(fixedTotal)} a month. Each month's list starts on the 1st. Emails 2 days before, 1 day before and the night before.` : "Nothing yet."}
        </p>
        <ul className="mt-2 flex flex-col divide-y">
          {running.map((f) => (
            <li key={f.id}>
              <button type="button" data-variant="ghost" onClick={() => setEditing(f)} className="flex w-full items-center gap-3 py-2.5 text-left">
                <span className="flex size-10 flex-none items-center justify-center rounded-xl bg-[#0ba5ec]/10 text-xl">{f.emoji ?? "🧾"}</span>
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{f.name}</span><span className="meta">On the {ordinal(f.due_day)}{f.due_day > 28 ? " (or the last day)" : ""}{f.ended_month ? ` · ends after ${fmt(addDays(f.ended_month, -1), { month: "long" })}` : ""}</span></span>
                <strong>{money(Number(f.amount_gbp))}</strong>
                <ChevronRight className="size-4 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ul>
        {stopped.length > 0 && (
          <details className="mt-2">
            <summary className="meta cursor-pointer">Stopped ({stopped.length})</summary>
            <ul className="mt-1 flex flex-col divide-y">
              {stopped.map((f) => (
                <li key={f.id}>
                  <button type="button" data-variant="ghost" onClick={() => setEditing(f)} className="flex w-full items-center gap-3 py-2 text-left opacity-70">
                    <span className="text-xl">{f.emoji ?? "🧾"}</span><span className="flex-1">{f.name}</span><span>{money(Number(f.amount_gbp))}</span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {/* Quiet links to the other money pages */}
      <div className="grid grid-cols-2 gap-3">
        <Link href="/shopping" className="flex items-center gap-2 rounded-2xl border bg-card p-3 text-foreground no-underline">
          <ShoppingCart className="size-5" style={{ color: MONEY }} />
          <span className="min-w-0 flex-1"><span className="block text-sm text-muted-foreground">Shopping</span><strong>{money(p.shopping)}</strong></span>
        </Link>
        <Link href={`/bank?month=${p.month.slice(0, 7)}`} className="flex items-center gap-2 rounded-2xl border bg-card p-3 text-foreground no-underline">
          <Landmark className="size-5" style={{ color: MONEY }} />
          <span className="min-w-0 flex-1"><span className="block text-sm text-muted-foreground">Bank</span>{p.bank.has ? <strong>−{money(Math.round(p.bank.out))}</strong> : <span className="text-sm">Upload a statement</span>}</span>
        </Link>
      </div>

      <PaySheet
        bill={payBill}
        today={p.today}
        emoji={payBill ? emojiOf(payBill) : ""}
        canMakeFixed={!!payBill?.id && p.legacyMonthly.includes(payBill.id)}
        onClose={() => setPayKey(null)}
        onPaid={(b, yes) => { markPaid(b, yes); setPayKey(null); }}
        onSkip={(b, yes) => { skip(b, yes); setPayKey(null); }}
        onEditFixed={(id) => { setPayKey(null); const f = fixedById.get(id); if (f) setEditing(f); }}
        onMakeFixed={(id) => { setPayKey(null); start(async () => { const r = await makeFixed(id); if (r && "error" in r && r.error) toast.error(r.error); else toast.success("Now a fixed monthly bill"); }); }}
      />
      <BillEditor bill={editing} today={p.today} onClose={() => setEditing(null)} />
    </div>
  );
}

function BillList({ bills, today, emojiOf, onOpen, onTick }: { bills: Bill[]; today: string; emojiOf: (b: Bill) => string; onOpen: (key: string) => void; onTick: (b: Bill) => void }) {
  return (
    <ul className="mt-2 flex flex-col divide-y">
      {bills.map((b) => {
        const w = whenLabel(b, today);
        return (
          <li key={b.key} className="flex items-center gap-3 py-2.5">
            <button
              type="button"
              data-variant="ghost"
              onClick={() => onTick(b)}
              aria-label={b.paid ? "Mark not paid" : "Paid?"}
              className="flex size-8 flex-none items-center justify-center rounded-full border-2 transition-colors"
              style={{ borderColor: b.paid ? GREEN : w.tone === "late" ? RED : "#98a2b3", background: b.paid ? GREEN : "transparent" }}
            >
              {b.paid && <Check className="size-4 text-white" />}
            </button>
            <button type="button" data-variant="ghost" onClick={() => onOpen(b.key)} className={cn("flex min-w-0 flex-1 items-center gap-3 text-left", (b.paid || b.skipped) && "opacity-60")}>
              <span className="text-xl">{emojiOf(b)}</span>
              <span className="min-w-0 flex-1">
                <span className={cn("block truncate font-medium", b.skipped && "line-through")}>{b.name}</span>
                <span className="text-sm" style={{ color: w.tone === "late" ? RED : w.tone === "soon" ? "#dc6803" : w.tone === "ok" ? GREEN : "var(--muted-foreground)" }}>{w.text}</span>
              </span>
              <strong className={cn(b.paid && "line-through decoration-1")}>{money(b.amount_gbp)}</strong>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function PaySheet({ bill, today, emoji, canMakeFixed, onClose, onPaid, onSkip, onEditFixed, onMakeFixed }: {
  bill: Bill | null; today: string; emoji: string; canMakeFixed: boolean;
  onClose: () => void; onPaid: (b: Bill, yes: boolean) => void; onSkip: (b: Bill, yes: boolean) => void; onEditFixed: (id: string) => void; onMakeFixed: (id: string) => void;
}) {
  if (!bill) return null;
  const b = bill;
  const w = whenLabel(b, today);
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>
        <DrawerTitle className="sr-only">{b.name}</DrawerTitle>
        <DrawerDescription className="sr-only">Say if this bill was paid.</DrawerDescription>
        <div className="flex flex-col items-center gap-1 pb-2 text-center">
          <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex size-16 items-center justify-center rounded-2xl bg-[#0ba5ec]/10 text-4xl">{emoji}</motion.div>
          <div className="mt-2 text-xl font-semibold">{b.name}</div>
          <div className="text-3xl font-bold">{money(b.amount_gbp)}</div>
          <div className="text-sm text-muted-foreground">{b.due_date ? fmt(b.due_date, { weekday: "long", day: "numeric", month: "long" }) : "No date"}</div>
        </div>

        {b.paid ? (
          <div className="flex flex-col gap-3 pt-2">
            <div className="flex items-center justify-center gap-2 rounded-2xl bg-[#12b76a]/10 py-3 font-semibold text-[#027a48]"><Check className="size-5" /> Paid</div>
            <button type="button" data-variant="ghost" onClick={() => onPaid(b, false)} className="h-11 rounded-xl border font-medium">Not paid after all</button>
          </div>
        ) : b.skipped ? (
          <div className="flex flex-col gap-3 pt-2">
            <p className="text-center text-muted-foreground">Skipped this month.</p>
            <button type="button" data-variant="ghost" onClick={() => onSkip(b, false)} className="h-11 rounded-xl border font-medium">Bring it back</button>
          </div>
        ) : (
          <div className="flex flex-col gap-3 pt-2">
            <p className="text-center text-lg font-semibold">Was it paid?</p>
            <button type="button" data-variant="ghost" onClick={() => onPaid(b, true)} className="flex h-14 items-center justify-center gap-2 rounded-2xl text-lg font-semibold text-white" style={{ background: GREEN }}>
              <Check className="size-6" /> Yes, paid
            </button>
            <button type="button" data-variant="ghost" onClick={onClose} className="h-12 rounded-2xl border font-medium">{w.tone === "late" ? "Not yet" : "Not yet, remind me"}</button>
            <button type="button" data-variant="ghost" onClick={() => onSkip(b, true)} className="h-10 text-sm text-muted-foreground">Not this month (skip)</button>
          </div>
        )}

        <div className="mt-3 flex flex-col gap-2 border-t pt-3">
          {b.fixed_bill_id && <button type="button" data-variant="ghost" onClick={() => onEditFixed(b.fixed_bill_id!)} className="h-10 rounded-xl text-sm font-medium" style={{ color: MONEY }}>Change this monthly bill</button>}
          {canMakeFixed && b.id && <button type="button" data-variant="ghost" onClick={() => onMakeFixed(b.id!)} className="h-10 rounded-xl text-sm font-medium" style={{ color: MONEY }}>Make it a fixed monthly bill</button>}
          {!b.fixed_bill_id && b.id && <Link href={`/money/${b.id}`} className="py-2 text-center text-sm">More options</Link>}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function BillEditor({ bill, today, onClose }: { bill: FixedBill | "new" | null; today: string; onClose: () => void }) {
  const isNew = bill === "new";
  const f = bill && bill !== "new" ? bill : null;
  const [once, setOnce] = useState(false);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState(1);
  const [date, setDate] = useState(today);
  const [emoji, setEmoji] = useState<string | null>(null);
  const [startNext, setStartNext] = useState(false);
  const [saving, start] = useTransition();
  const thisMonth = `${today.slice(0, 7)}-01`;
  const nextMonth = addMonths(thisMonth, 1);
  const todayDay = Number(today.slice(8, 10));

  useEffect(() => {
    if (!bill) return;
    setOnce(false);
    setName(f?.name ?? "");
    setAmount(f ? String(Number(f.amount_gbp)) : "");
    setDay(f?.due_day ?? 1);
    setEmoji(f?.emoji ?? null);
    setDate(today);
    setStartNext(f ? false : 1 < todayDay); // a new bill on the 1st, added on the 17th, starts next month
  }, [bill]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!bill) return null;

  function pickDay(d: number) {
    setDay(d);
    if (isNew) setStartNext(d < todayDay);
  }

  function save() {
    start(async () => {
      const r = once
        ? await addOneOffBill({ name, amount, date })
        : f
          ? await updateFixedBill(f.id, { name, amount, day, emoji })
          : await addFixedBill({ name, amount, day, emoji, startsMonth: startNext ? nextMonth : thisMonth });
      if (r && "error" in r && r.error) return void toast.error(r.error);
      toast.success(f ? "Saved" : once ? "Added" : `Added. It comes back every month on the ${ordinal(day)}.`);
      onClose();
    });
  }

  return (
    <Drawer open onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>
        <DrawerTitle className="text-lg font-semibold">{f ? `Change ${f.name}` : "Add a bill"}</DrawerTitle>
        <DrawerDescription className="sr-only">Name, amount and the day it goes out.</DrawerDescription>

        <div className="mt-3 flex flex-col gap-4">
          {isNew && (
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
              {[false, true].map((o) => (
                <button key={String(o)} type="button" data-variant="ghost" onClick={() => setOnce(o)} className={cn("h-10 rounded-lg text-sm font-semibold", once === o ? "bg-card shadow-sm" : "text-muted-foreground")}>
                  {o ? "Just once" : "Every month"}
                </button>
              ))}
            </div>
          )}

          <label className="flex flex-col gap-1 text-sm font-medium">
            What is it?
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Rent, Phone, Netflix" maxLength={80} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            How much? (£)
            <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0.00" />
          </label>

          {once ? (
            <label className="flex flex-col gap-1 text-sm font-medium">
              When?
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
          ) : (
            <>
              <div>
                <div className="mb-1.5 text-sm font-medium">Which day of the month does it go out?</div>
                <div className="grid grid-cols-7 gap-1.5">
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                    <button key={d} type="button" data-variant="ghost" onClick={() => pickDay(d)} className={cn("h-9 rounded-lg text-sm font-medium", day === d ? "text-white" : "bg-muted")} style={day === d ? { background: MONEY } : undefined}>
                      {d}
                    </button>
                  ))}
                </div>
                {day > 28 && <p className="meta mt-1" style={{ whiteSpace: "normal" }}>In shorter months it goes on the last day.</p>}
              </div>
              <div>
                <div className="mb-1.5 text-sm font-medium">Icon</div>
                <div className="flex flex-wrap gap-1.5">
                  {BILL_EMOJI.map((e) => (
                    <button key={e} type="button" data-variant="ghost" onClick={() => setEmoji(emoji === e ? null : e)} className={cn("size-10 rounded-xl text-xl", emoji === e ? "ring-2 ring-[#0ba5ec]" : "bg-muted")}>{e}</button>
                  ))}
                </div>
              </div>
              {isNew && (
                <div>
                  <div className="mb-1.5 text-sm font-medium">Start from</div>
                  <div className="grid grid-cols-2 gap-2">
                    {[false, true].map((n) => (
                      <button key={String(n)} type="button" data-variant="ghost" onClick={() => setStartNext(n)} className={cn("h-11 rounded-xl border text-sm font-medium", startNext === n && "text-white")} style={startNext === n ? { background: MONEY, borderColor: MONEY } : undefined}>
                        {fmt(n ? nextMonth : thisMonth, { month: "long" })}
                      </button>
                    ))}
                  </div>
                  {!startNext && day < todayDay && <p className="meta mt-1" style={{ whiteSpace: "normal" }}>The {ordinal(day)} has passed, so this month&apos;s one will ask if it was paid.</p>}
                </div>
              )}
            </>
          )}

          <button type="button" data-variant="ghost" disabled={saving || !name.trim() || !amount.trim()} onClick={save} className="h-12 rounded-2xl font-semibold text-white disabled:opacity-50" style={{ background: MONEY }}>
            {saving ? "Saving…" : f ? "Save" : "Add"}
          </button>

          {f && (
            <button
              type="button"
              data-variant="ghost"
              onClick={() => start(async () => { await stopFixedBill(f.id, !f.ended_month); toast(f.ended_month ? `${f.name} is back every month` : `${f.name} stops after ${fmt(today, { month: "long" })}`); onClose(); })}
              className="h-10 text-sm font-medium"
              style={{ color: f.ended_month ? MONEY : RED }}
            >
              {f.ended_month ? "Start it again" : `Stop it after ${fmt(today, { month: "long" })}`}
            </button>
          )}
          {f && !f.ended_month && <p className="meta text-center" style={{ whiteSpace: "normal" }}>Changes apply from this month. Paid bills keep their amount.</p>}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
