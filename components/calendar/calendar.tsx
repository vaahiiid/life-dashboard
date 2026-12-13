"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { toast, Toaster } from "sonner";
import { Check, ChevronLeft, ChevronRight, ExternalLink, MapPin, Plus, RefreshCw, Video } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { syncNow } from "@/app/calendar/actions";
import { createTask } from "@/app/tasks/actions";
import { createSession } from "@/app/workouts/actions";
import { savePerson } from "@/app/events/actions";
import { addDays } from "@/lib/dates";
import { SOURCE, SOURCES, type CalItem, type CalKind } from "@/lib/agenda";
import { cn } from "@/lib/utils";

export type View = "agenda" | "week" | "month";
const TZ = "Europe/London";
const f = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
const time = (iso: string) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(new Date(iso));
const minsOfDay = (iso: string) => { const [h, m] = time(iso).split(":").map(Number); return h * 60 + m; };
const mondayOf = (d: string) => { const w = new Date(`${d}T12:00:00Z`).getUTCDay(); return addDays(d, -((w + 6) % 7)); };
const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function sortItems(a: CalItem, b: CalItem) {
  const ta = a.start ? 1 : 0, tb = b.start ? 1 : 0;
  if (ta !== tb) return ta - tb; // all-day first
  if (a.start && b.start) return a.start.localeCompare(b.start);
  const order: CalKind[] = ["allday", "birthday", "bill", "gym", "learning", "task", "job", "meeting"];
  return order.indexOf(a.kind) - order.indexOf(b.kind) || a.title.localeCompare(b.title);
}

function useNarrow() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return narrow;
}

function useNow(ms = 30_000) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

export function CalendarView({ today, day, view, items: initial, syncedAt, hasFeeds }: { today: string; day: string; view: View; items: CalItem[]; syncedAt: string | null; hasFeeds: boolean }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  useEffect(() => setItems(initial), [initial]);
  const [hidden, setHidden] = useState<string[]>([]);
  const [open, setOpen] = useState<CalItem | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [syncing, startSync] = useTransition();
  const now = useNow();

  useEffect(() => { try { setHidden(JSON.parse(localStorage.getItem("ld-cal-hidden") ?? "[]")); } catch {} }, []);
  const toggle = (k: string) => setHidden((h) => { const n = h.includes(k) ? h.filter((x) => x !== k) : [...h, k]; localStorage.setItem("ld-cal-hidden", JSON.stringify(n)); return n; });

  // live: refresh every minute while the page is open, and when you come back to it
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 60_000);
    const vis = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", vis); };
  }, [router]);

  const go = (d: string, v: View = view) => router.push(`/calendar?d=${d}&v=${v}`, { scroll: false });
  const shown = useMemo(() => items.filter((i) => !hidden.includes(i.kind)), [items, hidden]);
  const byDay = useMemo(() => {
    const m = new Map<string, CalItem[]>();
    for (const i of shown) m.set(i.day, [...(m.get(i.day) ?? []), i]);
    for (const l of m.values()) l.sort(sortItems);
    return m;
  }, [shown]);

  const narrow = useNarrow();
  const step = view === "month" ? null : view === "week" ? (narrow ? 3 : 7) : 1;
  const prev = () => step ? go(addDays(day, -step)) : go(shiftMonth(day, -1));
  const next = () => step ? go(addDays(day, step)) : go(shiftMonth(day, 1));
  const title = view === "month" ? f(day, { month: "long", year: "numeric" }) : view === "week" ? (narrow ? weekTitle(day, addDays(day, 2)) : weekTitle(mondayOf(day), addDays(mondayOf(day), 6))) : f(day, { month: "long", year: "numeric" });
  const kindsPresent = new Set(items.map((i) => i.kind));

  return (
    <div className="pb-24">
      <Toaster position="bottom-center" richColors offset={90} />
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="m-0 mr-auto text-2xl font-bold">{title}</h1>
        <div className="flex items-center gap-1">
          <button type="button" data-variant="ghost" onClick={prev} aria-label="Back" className="flex size-9 items-center justify-center rounded-full border"><ChevronLeft className="size-4" /></button>
          <button type="button" data-variant="ghost" onClick={() => go(today)} className="h-9 rounded-full border px-3 text-sm font-semibold">Today</button>
          <button type="button" data-variant="ghost" onClick={next} aria-label="Forward" className="flex size-9 items-center justify-center rounded-full border"><ChevronRight className="size-4" /></button>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <div className="grid min-w-0 flex-1 grid-cols-3 gap-1 rounded-xl bg-muted p-1 sm:max-w-xs">
          {(["agenda", "week", "month"] as View[]).map((v) => (
            <button key={v} type="button" data-variant="ghost" onClick={() => go(day, v)} className={cn("min-w-0 rounded-lg px-1 py-1.5 text-sm capitalize", view === v ? "bg-card font-semibold shadow-xs" : "text-muted-foreground")}>{v === "agenda" ? "List" : v}</button>
          ))}
        </div>
        {hasFeeds && (
          <button type="button" data-variant="ghost" disabled={syncing} onClick={() => startSync(async () => { await syncNow(); router.refresh(); toast.success("Calendar updated"); })} className="flex h-9 flex-none items-center gap-1.5 rounded-full border px-2.5 text-xs text-muted-foreground" title={syncedAt && now ? `Google Calendar updated ${ago(syncedAt, now)}. Tap to update now.` : "Get the latest from Google Calendar"} aria-label="Update from Google Calendar">
            <RefreshCw className={cn("size-3.5", syncing && "animate-spin")} /> <span className="hidden sm:inline">{syncing ? "Updating" : syncedAt && now ? `Updated ${ago(syncedAt, now)}` : "Update"}</span>
          </button>
        )}
        <button type="button" data-variant="hero" onClick={() => setAdding(day)} className="flex h-9 flex-none items-center gap-1 rounded-full bg-[#465fff] px-3.5 text-sm font-semibold text-white"><Plus className="size-4" /> Add</button>
      </div>
      <div className="no-scrollbar -mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {SOURCES.filter((s) => kindsPresent.has(s.id) || ["meeting", "birthday", "task", "gym"].includes(s.id)).map((s) => {
          const on = !hidden.includes(s.id);
          return (
            <button key={s.id} type="button" data-variant="ghost" onClick={() => toggle(s.id)} className={cn("flex flex-none items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium", !on && "opacity-50")}>
              <span className="size-2.5 rounded-full" style={{ background: on ? s.color : "transparent", boxShadow: `inset 0 0 0 1.5px ${s.color}` }} />{s.label}
            </button>
          );
        })}
      </div>
      {!hasFeeds && (
        <p className="mt-2 rounded-xl bg-[#465fff]/10 px-3 py-2 text-sm" style={{ whiteSpace: "normal" }}>Your Google Calendar isn&apos;t linked yet. <Link href="/settings">Add it in Settings</Link> to see your meetings here.</p>
      )}

      <AnimatePresence mode="wait">
        <motion.div key={`${view}-${view === "month" ? day.slice(0, 7) : view === "week" ? (narrow ? day : mondayOf(day)) : day}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} className="mt-3">
          {view === "month" && <Month day={day} today={today} byDay={byDay} onPick={(d) => go(d, "agenda")} />}
          {view === "week" && <Week day={day} today={today} byDay={byDay} now={now} onOpen={setOpen} onPick={(d) => go(d, "agenda")} />}
          {view === "agenda" && <Agenda day={day} today={today} byDay={byDay} now={now} onOpen={setOpen} onPick={(d) => go(d)} onAdd={setAdding} />}
        </motion.div>
      </AnimatePresence>

      {open && <ItemSheet item={open} now={now} onClose={() => setOpen(null)} />}
      {adding && <AddSheet key={adding} day={adding} onClose={() => setAdding(null)} onAdded={(it) => { setItems((l) => [...l, it]); router.refresh(); }} />}
    </div>
  );
}

function shiftMonth(d: string, n: number) {
  const dt = new Date(`${d.slice(0, 7)}-01T12:00:00Z`);
  dt.setUTCMonth(dt.getUTCMonth() + n);
  return dt.toISOString().slice(0, 10);
}
function weekTitle(mon: string, sun: string) {
  return mon.slice(0, 7) === sun.slice(0, 7) ? `${Number(mon.slice(8))}–${f(sun, { day: "numeric", month: "short" })}` : `${f(mon, { day: "numeric", month: "short" })} – ${f(sun, { day: "numeric", month: "short" })}`;
}
function ago(iso: string, now: number) {
  const m = Math.round((now - Date.parse(iso)) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}
function liveLabel(i: CalItem, now: number | null) {
  if (!i.start || !now) return null;
  const s = Date.parse(i.start), e = i.end ? Date.parse(i.end) : s + 30 * 60000;
  if (now >= s && now < e) return { text: "Now", hot: true };
  const m = Math.round((s - now) / 60000);
  if (m > 0 && m <= 60) return { text: `in ${m} min`, hot: m <= 10 };
  return null;
}

/* ---------- List (agenda) ---------- */
function Agenda({ day, today, byDay, now, onOpen, onPick, onAdd }: { day: string; today: string; byDay: Map<string, CalItem[]>; now: number | null; onOpen: (i: CalItem) => void; onPick: (d: string) => void; onAdd: (d: string) => void }) {
  const mon = mondayOf(day);
  const days = Array.from({ length: 21 }, (_, i) => addDays(day, i));
  let emptyRun: string[] = [];
  const blocks: React.ReactNode[] = [];
  const flush = () => {
    if (!emptyRun.length) return;
    const a = emptyRun[0], b = emptyRun[emptyRun.length - 1];
    blocks.push(<p key={`e-${a}`} className="py-1 pl-14 text-xs text-muted-foreground">{a === b ? f(a, { weekday: "short", day: "numeric", month: "short" }) : `${f(a, { weekday: "short", day: "numeric" })} – ${f(b, { weekday: "short", day: "numeric", month: "short" })}`}: nothing planned</p>);
    emptyRun = [];
  };
  for (const d of days) {
    const list = byDay.get(d) ?? [];
    if (!list.length && d !== today && d !== day) { emptyRun.push(d); continue; }
    flush();
    const isToday = d === today;
    const nowMin = isToday && now ? minsOfDay(new Date(now).toISOString()) : null;
    let nowShown = false;
    blocks.push(
      <section key={d} className="flex gap-3 border-t py-3 first:border-t-0">
        <button type="button" data-variant="ghost" onClick={() => onAdd(d)} className="flex w-11 flex-none flex-col items-center" aria-label={`Add on ${d}`}>
          <span className={cn("text-[11px] font-semibold uppercase", isToday ? "text-[#465fff]" : "text-muted-foreground")}>{f(d, { weekday: "short" })}</span>
          <span className={cn("flex size-9 items-center justify-center rounded-full text-lg font-bold", isToday && "bg-[#465fff] text-white")}>{Number(d.slice(8))}</span>
        </button>
        <div className="grid min-w-0 flex-1 gap-1.5">
          {!list.length && <p className="py-2 text-sm text-muted-foreground">Nothing planned. Tap the date to add something.</p>}
          {list.map((i) => {
            const line = nowMin != null && !nowShown && i.start && minsOfDay(i.start) > nowMin ? (nowShown = true) : false;
            return (
              <div key={i.id}>
                {line && <NowLine />}
                <Row i={i} now={now} onOpen={onOpen} />
              </div>
            );
          })}
          {nowMin != null && !nowShown && list.some((i) => i.start) && <NowLine />}
        </div>
      </section>,
    );
  }
  flush();
  return (
    <div>
      <div className="mb-2 grid grid-cols-7 gap-1 rounded-2xl border bg-card p-1.5">
        {Array.from({ length: 7 }, (_, k) => addDays(mon, k)).map((d, k) => {
          const list = byDay.get(d) ?? [];
          return (
            <button key={d} type="button" data-variant="ghost" onClick={() => onPick(d)} className={cn("flex flex-col items-center gap-0.5 rounded-xl py-1.5", d === day && "bg-[#465fff]/10")}>
              <span className="text-[10px] text-muted-foreground">{DOW[k]}</span>
              <span className={cn("flex size-7 items-center justify-center rounded-full text-sm font-semibold", d === today && "bg-[#465fff] text-white")}>{Number(d.slice(8))}</span>
              <span className="flex h-1.5 gap-0.5">{[...new Set(list.map((i) => i.kind))].slice(0, 4).map((kk) => <span key={kk} className="size-1.5 rounded-full" style={{ background: SOURCE[kk].color }} />)}</span>
            </button>
          );
        })}
      </div>
      <div className="rounded-2xl border bg-card px-3">{blocks}</div>
    </div>
  );
}

function NowLine() {
  return <div className="relative my-0.5 flex items-center" aria-label="Now"><span className="size-2.5 rounded-full bg-[#f04438]" /><span className="h-0.5 flex-1 bg-[#f04438]" /></div>;
}

function Row({ i, now, onOpen }: { i: CalItem; now: number | null; onOpen: (i: CalItem) => void }) {
  const s = SOURCE[i.kind];
  const live = liveLabel(i, now);
  const past = i.start && now && Date.parse(i.end ?? i.start) < now;
  const body = (
    <>
      <span className="w-12 flex-none text-xs tabular-nums text-muted-foreground">{i.start ? time(i.start) : i.kind === "allday" ? "all day" : ""}</span>
      <span className="w-1 self-stretch rounded-full" style={{ background: s.color }} />
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate text-sm font-semibold", i.done && "text-muted-foreground line-through")}>{i.emoji ?? s.emoji} {i.title}</span>
        {(i.meta || i.end || i.location) && <span className="block truncate text-xs text-muted-foreground">{[i.start && i.end ? `${time(i.start)}–${time(i.end)}` : null, i.meta, i.location].filter(Boolean).join(" · ")}</span>}
      </span>
      {i.done && <Check className="size-4 flex-none text-[#12b76a]" />}
      {live && <span className={cn("flex-none rounded-full px-2 py-0.5 text-[11px] font-bold", live.hot ? "bg-[#f04438] text-white" : "bg-[#465fff]/10 text-[#465fff]")}>{live.text}</span>}
    </>
  );
  const cls = cn("flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left hover:bg-muted/60", past && "opacity-55");
  return i.href ? <Link href={i.href} className={cn(cls, "text-foreground no-underline")}>{body}</Link> : <button type="button" data-variant="ghost" onClick={() => onOpen(i)} className={cls}>{body}</button>;
}

/* ---------- Week ---------- */
function Week({ day, today, byDay, now, onOpen, onPick }: { day: string; today: string; byDay: Map<string, CalItem[]>; now: number | null; onOpen: (i: CalItem) => void; onPick: (d: string) => void }) {
  const mon = mondayOf(day);
  const narrow = useNarrow();
  // phone: a 3-day view starting on the chosen day; bigger screens: the whole week
  const first = narrow ? day : mon;
  const days = Array.from({ length: narrow ? 3 : 7 }, (_, k) => addDays(first, k));
  const cols = { gridTemplateColumns: `44px repeat(${days.length}, minmax(0, 1fr))` };
  const all = days.flatMap((d) => byDay.get(d) ?? []);
  const timed = all.filter((i) => i.start);
  const startH = Math.min(7, ...timed.map((i) => Math.floor(minsOfDay(i.start!) / 60)));
  const endH = Math.max(21, ...timed.map((i) => Math.ceil(minsOfDay(i.end ?? i.start!) / 60) || 24));
  const H = 48; // px per hour
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { scroller.current?.scrollTo({ top: Math.max(0, (8 - startH) * H) }); }, [startH]);
  const nowMin = now ? minsOfDay(new Date(now).toISOString()) : null;
  return (
    <div className="overflow-hidden rounded-2xl border bg-card">
      <div>
        <div className="grid border-b" style={cols}>
          <span className="" />
          {days.map((d) => (
            <button key={d} type="button" data-variant="ghost" onClick={() => onPick(d)} className="flex flex-col items-center py-2">
              <span className="text-[11px] text-muted-foreground">{f(d, { weekday: "short" })}</span>
              <span className={cn("flex size-8 items-center justify-center rounded-full font-bold", d === today && "bg-[#465fff] text-white")}>{Number(d.slice(8))}</span>
            </button>
          ))}
          <span className=" pr-1 text-right text-[10px] text-muted-foreground">all day</span>
          {days.map((d) => (
            <div key={d} className="grid min-w-0 content-start gap-0.5 overflow-hidden border-l p-0.5">
              {(byDay.get(d) ?? []).filter((i) => !i.start).map((i) => <Chip key={i.id} i={i} onOpen={onOpen} />)}
            </div>
          ))}
        </div>
        <div ref={scroller} className="no-scrollbar relative max-h-[60vh] overflow-y-auto">
          <div className="grid" style={{ ...cols, height: (endH - startH) * H }}>
            <div className="relative">
              {Array.from({ length: endH - startH }, (_, h) => <span key={h} className="absolute right-1 -translate-y-1/2 text-[10px] text-muted-foreground" style={{ top: h * H }}>{h ? `${String(startH + h).padStart(2, "0")}:00` : ""}</span>)}
            </div>
            {days.map((d) => {
              const list = (byDay.get(d) ?? []).filter((i) => i.start);
              return (
                <div key={d} className="relative border-l" style={{ backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${H - 1}px, color-mix(in srgb, var(--foreground) 7%, transparent) ${H - 1}px ${H}px)` }}>
                  {list.map((i, idx) => {
                    const s = minsOfDay(i.start!) - startH * 60;
                    const e = i.end ? Math.max(s + 20, minsOfDay(i.end) - startH * 60 || (endH - startH) * 60) : s + 30;
                    const overlap = list.filter((o, k) => k < idx && minsOfDay(o.start!) < minsOfDay(i.start!) + 1 && (o.end ? minsOfDay(o.end) : minsOfDay(o.start!) + 30) > minsOfDay(i.start!)).length;
                    const c = SOURCE[i.kind].color;
                    return (
                      <button key={i.id} type="button" data-variant="ghost" onClick={() => onOpen(i)} className="absolute overflow-hidden rounded-lg border-l-[3px] px-1.5 py-0.5 text-left text-[11px] leading-tight" style={{ top: (s / 60) * H, height: Math.max(18, ((e - s) / 60) * H - 2), left: `${2 + overlap * 12}%`, right: 2, background: `color-mix(in srgb, ${c} 14%, var(--card))`, borderColor: c }}>
                        <span className="block truncate font-semibold">{i.title}</span>
                        <span className="block truncate text-muted-foreground">{time(i.start!)}</span>
                      </button>
                    );
                  })}
                  {d === today && nowMin != null && nowMin / 60 >= startH && nowMin / 60 <= endH && (
                    <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: ((nowMin - startH * 60) / 60) * H }}><span className="-ml-1 size-2 rounded-full bg-[#f04438]" /><span className="h-0.5 flex-1 bg-[#f04438]" /></div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function Chip({ i, onOpen }: { i: CalItem; onOpen: (i: CalItem) => void }) {
  const c = SOURCE[i.kind].color;
  const inner = <span className={cn("block truncate rounded-md px-1.5 py-0.5 text-[11px] font-medium", i.done && "line-through opacity-60")} style={{ background: `color-mix(in srgb, ${c} 15%, transparent)`, color: `color-mix(in srgb, ${c} 75%, var(--foreground))` }}>{i.emoji ?? SOURCE[i.kind].emoji} {i.title}</span>;
  return i.href ? <Link href={i.href} className="block min-w-0 no-underline">{inner}</Link> : <button type="button" data-variant="ghost" onClick={() => onOpen(i)} className="block w-full min-w-0 text-left">{inner}</button>;
}

/* ---------- Month ---------- */
function Month({ day, today, byDay, onPick }: { day: string; today: string; byDay: Map<string, CalItem[]>; onPick: (d: string) => void }) {
  const first = `${day.slice(0, 7)}-01`;
  const start = mondayOf(first);
  const cells = Array.from({ length: 42 }, (_, k) => addDays(start, k));
  const rows = cells[35].slice(0, 7) !== day.slice(0, 7) ? 5 : 6;
  return (
    <div className="overflow-hidden rounded-2xl border bg-card">
      <div className="grid grid-cols-7 border-b text-center text-[11px] font-semibold text-muted-foreground">{DOW.map((d) => <span key={d} className="py-1.5">{d}</span>)}</div>
      <div className="grid grid-cols-7">
        {cells.slice(0, rows * 7).map((d) => {
          const list = byDay.get(d) ?? [];
          const inMonth = d.slice(0, 7) === day.slice(0, 7);
          return (
            <button key={d} type="button" data-variant="ghost" onClick={() => onPick(d)} className={cn("flex min-h-[74px] flex-col gap-0.5 border-b border-r p-1 text-left sm:min-h-[104px]", !inMonth && "bg-muted/30 text-muted-foreground")}>
              <span className={cn("flex size-6 items-center justify-center rounded-full text-xs font-semibold", d === today && "bg-[#465fff] text-white")}>{Number(d.slice(8))}</span>
              {/* phone: coloured dots; bigger screens: chips */}
              <span className="flex flex-wrap gap-0.5 sm:hidden">{list.slice(0, 6).map((i) => <span key={i.id} className="size-1.5 rounded-full" style={{ background: SOURCE[i.kind].color }} />)}</span>
              <span className="hidden min-w-0 flex-col gap-0.5 sm:flex">
                {list.slice(0, 3).map((i) => (
                  <span key={i.id} className={cn("truncate rounded px-1 text-[11px]", i.done && "line-through opacity-60")} style={{ background: `color-mix(in srgb, ${SOURCE[i.kind].color} 14%, transparent)` }}>{i.start ? `${time(i.start)} ` : ""}{i.title}</span>
                ))}
                {list.length > 3 && <span className="px-1 text-[10px] text-muted-foreground">+{list.length - 3} more</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Sheets ---------- */
function ItemSheet({ item, now, onClose }: { item: CalItem; now: number | null; onClose: () => void }) {
  const s = SOURCE[item.kind];
  const live = liveLabel(item, now);
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: `color-mix(in srgb, ${s.color} 14%, transparent)`, color: s.color }}>{s.emoji} {s.label}</span>
        <DrawerTitle className="m-0 mt-2 text-xl font-bold !text-foreground" style={{ whiteSpace: "normal" }}>{item.title}</DrawerTitle>
        <DrawerDescription className="mt-1 text-sm text-muted-foreground">
          {f(item.day, { weekday: "long", day: "numeric", month: "long" })}{item.start ? ` · ${time(item.start)}${item.end ? `–${time(item.end)}` : ""}` : " · all day"}{item.meta ? ` · ${item.meta}` : ""}
        </DrawerDescription>
        {item.location && <p className="mt-3 flex items-start gap-2 text-sm" style={{ whiteSpace: "normal" }}><MapPin className="mt-0.5 size-4 flex-none text-muted-foreground" />{item.location}</p>}
        {live && <p className="mt-3 text-sm font-semibold" style={{ color: live.hot ? "#f04438" : "#465fff" }}>{live.text === "Now" ? "Happening now" : `Starts ${live.text}`}</p>}
        <div className="mt-4 grid gap-2">
          {item.join && <a href={item.join} target="_blank" rel="noreferrer" className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[#465fff] font-semibold text-white no-underline"><Video className="size-5" /> Join the call</a>}
          {item.location && !/^https?:\/\/|teams|zoom|google meet|webex|online/i.test(item.location) && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.location)}`} target="_blank" rel="noreferrer" className="flex h-11 items-center justify-center gap-2 rounded-xl border font-medium text-foreground no-underline"><MapPin className="size-4" /> Open in Maps</a>}
          {(item.kind === "meeting" || item.kind === "allday") && <a href="https://calendar.google.com/calendar/r" target="_blank" rel="noreferrer" className="flex h-11 items-center justify-center gap-2 rounded-xl border font-medium text-foreground no-underline"><ExternalLink className="size-4" /> Change it in Google Calendar</a>}
        </div>
        {(item.kind === "meeting" || item.kind === "allday") && <p className="mt-2 text-xs text-muted-foreground" style={{ whiteSpace: "normal" }}>Meetings come from your Google Calendar. Changes you make there show here within a few minutes.</p>}
      </DrawerContent>
    </Drawer>
  );
}

type AddKind = "task" | "birthday" | "gym";
function AddSheet({ day, onClose, onAdded }: { day: string; onClose: () => void; onAdded: (i: CalItem) => void }) {
  const [kind, setKind] = useState<AddKind>("task");
  const [title, setTitle] = useState("");
  const [d, setD] = useState(day);
  const [gymKind, setGymKind] = useState("gym");
  const [pending, start] = useTransition();
  const kinds: { id: AddKind; label: string; emoji: string; color: string }[] = [
    { id: "task", label: "Task", emoji: "✅", color: SOURCE.task.color },
    { id: "birthday", label: "Birthday", emoji: "🎂", color: SOURCE.birthday.color },
    { id: "gym", label: "Workout", emoji: "🏋️", color: SOURCE.gym.color },
  ];
  const col = kinds.find((k) => k.id === kind)!.color;

  function save() {
    if (kind !== "gym" && !title.trim()) return void toast.error("Type a name first");
    start(async () => {
      let id: string | null = null;
      if (kind === "task") id = await createTask({ title: title.trim(), due: d, someday: false, priority: 2, categoryId: null });
      if (kind === "birthday") id = await savePerson({ title: title.trim(), kind: "birthday", month: Number(d.slice(5, 7)), day: Number(d.slice(8)), year: null, repeats: "yearly", remind_days: 7, notes: null, relation: null, emoji: null, color: null, phone: null, message: null });
      if (kind === "gym") id = await createSession({ day: d, kind: gymKind, notes: title.trim() || null });
      if (!id) return void toast.error("Couldn't save. Try again.");
      onAdded({ id: `${id}${kind === "birthday" ? `:${d.slice(0, 4)}` : ""}`, kind, title: title.trim() || (gymKind === "crossfit" ? "CrossFit" : gymKind === "gym" ? "Gym" : "Workout"), day: d, start: null, end: null, href: kind === "task" ? `/tasks?open=${id}` : kind === "birthday" ? `/events?open=${id}` : `/workouts/${id}` });
      toast.success("Added to your calendar");
      onClose();
    });
  }

  return (
    <Drawer open onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>
        <DrawerTitle className="m-0 text-xl font-bold !text-foreground">Add to {f(d, { weekday: "long", day: "numeric", month: "short" })}</DrawerTitle>
        <DrawerDescription className="sr-only">Add a task, birthday or workout on this day.</DrawerDescription>
        <div className="mt-3 grid grid-cols-3 gap-1.5">
          {kinds.map((k) => (
            <button key={k.id} type="button" data-variant="ghost" onClick={() => setKind(k.id)} className="flex flex-col items-center rounded-xl border py-2 text-xs" style={kind === k.id ? { background: k.color, borderColor: k.color, color: "#fff", fontWeight: 600 } : undefined}><span className="text-lg">{k.emoji}</span>{k.label}</button>
          ))}
        </div>
        <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} placeholder={kind === "task" ? "e.g. Send CV to Arup" : kind === "birthday" ? "Whose birthday? e.g. Sara" : "Name (optional), e.g. Leg day"} className="mt-3 w-full" />
        {kind === "gym" && (
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {[["gym", "🏋️ Gym"], ["crossfit", "🔥 CrossFit"], ["other", "🏃 Other"]].map(([id, l]) => <button key={id} type="button" data-variant="ghost" onClick={() => setGymKind(id)} className={cn("rounded-xl border py-2 text-sm", gymKind === id && "border-foreground bg-foreground text-background")}>{l}</button>)}
          </div>
        )}
        <label className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">Date <input type="date" value={d} onChange={(e) => e.target.value && setD(e.target.value)} className="!w-auto" /></label>
        {kind === "birthday" && <p className="mt-1 text-xs text-muted-foreground">Repeats every year. Add the year, phone and gift ideas on the Birthdays page.</p>}
        <button type="button" data-variant="hero" disabled={pending} onClick={save} className="mt-4 h-12 w-full rounded-xl font-semibold text-white disabled:opacity-60" style={{ background: col }}>Add</button>
        <p className="mt-2 text-center text-xs text-muted-foreground">Meetings: add them in Google Calendar and they appear here.</p>
      </DrawerContent>
    </Drawer>
  );
}
