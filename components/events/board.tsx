"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import confetti from "canvas-confetti";
import { Toaster } from "sonner";
import { Bell, CalendarDays, Gift, PartyPopper, Plus, Search, Send } from "lucide-react";
import { MONTHS, nextOccurrence, personColour, RELATION, RELATIONS, initials, type Person, type Upcoming } from "@/lib/events";
import { cn } from "@/lib/utils";
import { PersonSheet } from "./person-sheet";
import { PersonEditor, blankPerson } from "./editor";
import { WishSheet } from "./wish-sheet";

export type PersonUp = Person & Upcoming;
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

export function Avatar({ p, size = 44 }: { p: Pick<Person, "title" | "color" | "emoji">; size?: number }) {
  const col = personColour(p);
  return (
    <span className="flex flex-none items-center justify-center rounded-full font-bold text-white" style={{ width: size, height: size, background: `linear-gradient(135deg, ${col}, color-mix(in srgb, ${col} 60%, #fff))`, fontSize: p.emoji ? size * 0.5 : size * 0.36 }}>
      {p.emoji || initials(p.title)}
    </span>
  );
}

export function whenLabel(n: number) {
  return n === 0 ? "Today 🎉" : n === 1 ? "Tomorrow" : n < 7 ? `In ${n} days` : n < 60 ? `In ${n} days` : `In ${Math.round(n / 30)} months`;
}
export function turnsLabel(u: PersonUp) {
  if (!u.years) return null;
  return u.kind === "birthday" ? `turns ${u.years}` : `${u.years} year${u.years === 1 ? "" : "s"}`;
}

export function BirthdayBoard({ today, initial, openId }: { today: string; initial: Person[]; openId?: string }) {
  const [people, setPeople] = useState(initial);
  const [rel, setRel] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(openId ?? null);
  const [editing, setEditing] = useState<Person | null>(null);
  const [wish, setWish] = useState<PersonUp | null>(null);
  const year = Number(today.slice(0, 4));

  const upcoming = useMemo(() => people.map((p) => { const u = nextOccurrence(p, today); return u ? ({ ...p, ...u } as PersonUp) : null; }).filter(Boolean).sort((a, b) => a!.daysUntil - b!.daysUntil || a!.title.localeCompare(b!.title)) as PersonUp[], [people, today]);
  const past = people.filter((p) => !upcoming.some((u) => u.id === p.id));
  const filtered = upcoming.filter((u) => (rel === "all" || (u.relation ?? "other") === rel) && (!q.trim() || u.title.toLowerCase().includes(q.trim().toLowerCase())));
  const todays = upcoming.filter((u) => u.daysUntil === 0);
  const next = upcoming[0];

  // month buckets, starting this month
  const thisMonth = Number(today.slice(5, 7));
  const months = Array.from({ length: 12 }, (_, i) => {
    const m = ((thisMonth - 1 + i) % 12) + 1;
    const y = year + Math.floor((thisMonth - 1 + i) / 12);
    return { m, y, list: filtered.filter((u) => Number(u.date.slice(5, 7)) === m && Number(u.date.slice(0, 4)) === y) };
  });
  const counts = months.map((x) => upcoming.filter((u) => Number(u.date.slice(5, 7)) === x.m && Number(u.date.slice(0, 4)) === x.y).length);
  const maxCount = Math.max(1, ...counts);
  const refs = useRef<Record<number, HTMLElement | null>>({});

  const party = useRef(false);
  useEffect(() => {
    if (todays.length && !party.current) {
      party.current = true;
      confetti({ particleCount: 160, spread: 90, origin: { y: 0.25 }, colors: ["#ee46bc", "#7a5af8", "#f79009", "#12b76a", "#465fff"] });
    }
  }, [todays.length]);

  const openP = upcoming.find((u) => u.id === open) ?? null;
  const openPast = !openP ? people.find((p) => p.id === open) ?? null : null;

  return (
    <div className="pb-24">
      <Toaster position="bottom-center" richColors offset={90} />

      {/* Hero */}
      {next ? (
        <section className="relative overflow-hidden rounded-3xl p-5 text-white shadow-lg" style={{ background: todays.length ? "linear-gradient(135deg,#f79009,#ee46bc 55%,#7a5af8)" : "linear-gradient(135deg,#ee46bc,#7a5af8 70%,#465fff)" }}>
          <div className="pointer-events-none absolute -bottom-6 -left-4 text-[90px] opacity-10">{todays.length ? "🎉" : "🎂"}</div>
          <p className="text-sm opacity-90">{todays.length ? "Today" : "Next up"}</p>
          <div className="mt-2 flex items-center gap-4">
            <motion.div initial={{ scale: 0.6, rotate: -10 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 14 }}>
              <Avatar p={next} size={72} />
            </motion.div>
            <div className="min-w-0 flex-1">
              <h1 className="m-0 truncate text-2xl font-bold !text-white">{todays.length > 1 ? `${todays.length} celebrations` : next.title}</h1>
              <p className="text-sm opacity-90">{fmt(next.date, { weekday: "long", day: "numeric", month: "long" })}{turnsLabel(next) ? ` · ${turnsLabel(next)}` : ""}</p>
            </div>
            <div className="flex flex-none flex-col items-center rounded-2xl bg-white/20 px-3 py-2 backdrop-blur">
              <span className="text-3xl font-bold tabular-nums leading-none">{next.daysUntil}</span>
              <span className="text-[11px] opacity-90">{next.daysUntil === 1 ? "day" : "days"}</span>
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <button type="button" data-variant="hero" onClick={() => setWish(next)} className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-white font-semibold text-[#c11574]">
              <Send className="size-4" /> {next.wished_years.includes(Number(next.date.slice(0, 4))) ? "Wished ✓" : "Send wishes"}
            </button>
            <button type="button" data-variant="ghost" onClick={() => setOpen(next.id)} className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-white/20 px-4 font-semibold">
              <Gift className="size-4" /> Gift ideas{next.gifts.length ? ` (${next.gifts.filter((g) => !g.done).length})` : ""}
            </button>
          </div>
        </section>
      ) : (
        <section className="rounded-3xl p-6 text-center text-white shadow-lg" style={{ background: "linear-gradient(135deg,#ee46bc,#7a5af8)" }}>
          <p className="text-5xl">🎂</p>
          <h1 className="m-0 mt-2 text-2xl font-bold !text-white">Never miss a birthday</h1>
          <p className="mt-1 text-sm opacity-90" style={{ whiteSpace: "normal" }}>Add family and friends. You get an email before the day, and on the day you can send a wish in one tap.</p>
        </section>
      )}

      {/* Year at a glance */}
      {upcoming.length > 0 && (
        <div className="no-scrollbar mt-4 flex gap-1.5 overflow-x-auto pb-1">
          {months.map((x, i) => (
            <button key={`${x.y}-${x.m}`} type="button" data-variant="ghost" onClick={() => refs.current[i]?.scrollIntoView({ behavior: "smooth", block: "start" })} className={cn("flex w-12 flex-none flex-col items-center gap-1 rounded-xl border bg-card py-2", counts[i] === 0 && "opacity-50")}>
              <span className="flex h-8 items-end"><span className="w-2.5 rounded-full bg-[#ee46bc]" style={{ height: counts[i] ? `${8 + (counts[i] / maxCount) * 24}px` : 3, opacity: counts[i] ? 1 : 0.25 }} /></span>
              <span className="text-[11px] font-semibold">{MONTHS[x.m - 1].slice(0, 3)}</span>
              <span className="text-[10px] text-muted-foreground">{counts[i] || "–"}</span>
            </button>
          ))}
        </div>
      )}

      <div className="mt-4 flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people" className="w-full !pl-9" />
        </div>
        <button type="button" data-variant="hero" onClick={() => setEditing(blankPerson())} className="flex h-10 flex-none items-center gap-1 rounded-full bg-[#ee46bc] px-4 text-sm font-semibold text-white"><Plus className="size-4" /> Add</button>
      </div>
      <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto pb-1">
        {[{ id: "all", label: "Everyone", emoji: "🎈", color: "#101828" }, ...RELATIONS].map((r) => (
          <button key={r.id} type="button" data-variant="ghost" onClick={() => setRel(r.id)} className="flex-none rounded-full border px-3 py-1.5 text-sm" style={rel === r.id ? { background: r.color, borderColor: r.color, color: "#fff", fontWeight: 600 } : undefined}>{r.emoji} {r.label}</button>
        ))}
      </div>

      {months.map((x, i) => x.list.length > 0 && (
        <section key={`${x.y}-${x.m}`} ref={(el) => { refs.current[i] = el; }} className="mt-5 scroll-mt-20">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><CalendarDays className="size-3.5" /> {MONTHS[x.m - 1]}{x.y !== year ? ` ${x.y}` : ""}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <AnimatePresence initial={false}>
              {x.list.map((u) => <PersonRow key={u.id} u={u} onOpen={() => setOpen(u.id)} />)}
            </AnimatePresence>
          </div>
        </section>
      ))}
      {upcoming.length > 0 && filtered.length === 0 && <p className="mt-6 text-center text-sm text-muted-foreground">No one matches.</p>}

      {past.length > 0 && (
        <details className="mt-6">
          <summary className="cursor-pointer text-sm font-semibold text-muted-foreground">Past one-off dates ({past.length})</summary>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {past.map((p) => (
              <button key={p.id} type="button" data-variant="ghost" onClick={() => setOpen(p.id)} className="flex items-center gap-3 rounded-2xl border bg-card p-3 text-left opacity-70">
                <Avatar p={p} size={36} />
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.title}</span><span className="text-xs text-muted-foreground">{p.day} {MONTHS[p.month - 1]} {p.year}</span></span>
              </button>
            ))}
          </div>
        </details>
      )}

      {(openP || openPast) && (
        <PersonSheet
          key={open!}
          p={(openP ?? openPast)!}
          up={openP}
          today={today}
          onClose={() => setOpen(null)}
          onChange={(c) => setPeople((l) => l.map((x) => (x.id === open ? { ...x, ...c } : x)))}
          onEdit={() => { setEditing((openP ?? openPast)!); setOpen(null); }}
          onWish={() => { if (openP) { setWish(openP); setOpen(null); } }}
          onDeleted={() => { setPeople((l) => l.filter((x) => x.id !== open)); setOpen(null); }}
        />
      )}
      {editing && (
        <PersonEditor key={editing.id || "new"} initial={editing} onClose={() => setEditing(null)} onSaved={(p) => setPeople((l) => (l.some((x) => x.id === p.id) ? l.map((x) => (x.id === p.id ? p : x)) : [...l, p]))} />
      )}
      {wish && (
        <WishSheet key={wish.id} u={wish} onClose={() => setWish(null)} onWished={(ys) => setPeople((l) => l.map((x) => (x.id === wish.id ? { ...x, wished_years: ys } : x)))} />
      )}
    </div>
  );
}

function PersonRow({ u, onOpen }: { u: PersonUp; onOpen: () => void }) {
  const soon = u.daysUntil <= u.remind_days;
  const r = RELATION[u.relation ?? ""];
  const wished = u.wished_years.includes(Number(u.date.slice(0, 4)));
  const giftsOpen = u.gifts.filter((g) => !g.done).length;
  return (
    <motion.button layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} type="button" data-variant="ghost" onClick={onOpen} className={cn("flex items-center gap-3 rounded-2xl border bg-card p-3 text-left shadow-xs", u.daysUntil === 0 && "border-[#ee46bc]/40 bg-[#ee46bc]/5")}>
      <div className="flex w-11 flex-none flex-col items-center rounded-xl bg-muted/70 py-1">
        <span className="text-lg font-bold leading-tight tabular-nums">{Number(u.date.slice(8))}</span>
        <span className="text-[10px] uppercase text-muted-foreground">{fmt(u.date, { weekday: "short" })}</span>
      </div>
      <Avatar p={u} size={40} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{u.title}</span>
        <span className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
          {u.kind === "anniversary" ? "💍" : u.kind === "other" ? "📅" : "🎂"} {turnsLabel(u) ?? (u.kind === "birthday" ? "Birthday" : u.kind === "anniversary" ? "Anniversary" : "Every year")}
          {r ? ` · ${r.label}` : ""}
          {giftsOpen > 0 && <span className="flex items-center gap-0.5"><Gift className="size-3" />{giftsOpen}</span>}
        </span>
      </span>
      <span className={cn("flex flex-none items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold", u.daysUntil === 0 ? "bg-[#ee46bc] text-white" : soon ? "bg-[#f79009]/15 text-[#b54708]" : "bg-muted text-muted-foreground")}>
        {wished ? "Wished ✓" : u.daysUntil === 0 ? <><PartyPopper className="size-3.5" /> Today</> : soon ? <><Bell className="size-3" /> {whenLabel(u.daysUntil)}</> : whenLabel(u.daysUntil)}
      </span>
    </motion.button>
  );
}
