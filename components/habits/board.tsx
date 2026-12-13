"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import confetti from "canvas-confetti";
import { toast, Toaster } from "sonner";
import { Check, ChevronDown, Flame, MoreHorizontal, Pause, Plus, Sparkles } from "lucide-react";
import { setCheck } from "@/app/habits/actions";
import { addDays } from "@/lib/dates";
import {
  dueOn, fmtNum, goalLabel, habitColour, isDone, isWeekly, mondayOfDay, progress, tapsCount, scheduledOn, streaks, TIMES, weekDone, WEEKDAY_SHORT,
  type Check as CheckT, type CheckMap, type Habit,
} from "@/lib/habits";
import { cn } from "@/lib/utils";
import { HabitEditor, blankHabit } from "./editor";
import { HabitDetail } from "./detail";
import { Ring } from "./ring";

const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

function nowPart(): (typeof TIMES)[number]["id"] {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/London" }).format(new Date()));
  return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}

export function HabitBoard({ today, initialHabits, initialChecks, openId }: { today: string; initialHabits: Habit[]; initialChecks: CheckMap; openId?: string }) {
  const [habits, setHabits] = useState(initialHabits);
  const [checks, setChecks] = useState(initialChecks);
  const [day, setDay] = useState(today);
  const [editing, setEditing] = useState<Habit | null>(null);
  const [detail, setDetail] = useState<string | null>(openId ?? null);
  const [showPaused, setShowPaused] = useState(false);
  const [showOther, setShowOther] = useState(false);
  const [part, setPart] = useState<string | null>(null);
  useEffect(() => setPart(nowPart()), []);

  const active = habits.filter((h) => !h.archived);
  const paused = habits.filter((h) => h.archived);
  const due = active.filter((h) => dueOn(h, checks[h.id], day) || isDone(checks[h.id]?.[day]));
  const other = active.filter((h) => !due.includes(h));
  const doneN = due.filter((h) => isDone(checks[h.id]?.[day])).length;
  const skipN = due.filter((h) => checks[h.id]?.[day]?.status === "skip").length;
  const goalN = due.length - skipN;

  // week strip: share of due habits done each day
  const monday = mondayOfDay(today);
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map((d) => {
    const list = active.filter((h) => new Date(h.created_at) <= new Date(`${d}T23:59:59Z`) && (isWeekly(h) ? isDone(checks[h.id]?.[d]) : scheduledOn(h, d)) && checks[h.id]?.[d]?.status !== "skip");
    const n = list.filter((h) => isDone(checks[h.id]?.[d])).length;
    return { d, pct: list.length ? n / list.length : 0, any: list.length > 0 };
  });

  // perfect days this month
  const perfectDays = useMemo(() => {
    let n = 0;
    for (let d = `${today.slice(0, 7)}-01`; d <= today; d = addDays(d, 1)) {
      const list = active.filter((h) => !isWeekly(h) && scheduledOn(h, d) && new Date(h.created_at) <= new Date(`${d}T23:59:59Z`) && checks[h.id]?.[d]?.status !== "skip");
      if (list.length && list.every((h) => isDone(checks[h.id]?.[d]))) n++;
    }
    return n;
  }, [active, checks, today]);

  // "never miss twice": scheduled yesterday, missed, not done today yet
  const yesterday = addDays(today, -1);
  const missTwice = day === today ? active.filter((h) => !isWeekly(h) && scheduledOn(h, yesterday) && !checks[h.id]?.[yesterday] && new Date(h.created_at) < new Date(`${yesterday}T23:59:59Z`) && !isDone(checks[h.id]?.[today])) : [];

  const celebrated = useRef(false);
  function write(h: Habit, d: string, c: CheckT | null, undo?: CheckT | null) {
    const before = checks[h.id]?.[d] ?? null;
    setChecks((m) => {
      const days = { ...(m[h.id] ?? {}) };
      if (c) days[d] = c;
      else delete days[d];
      return { ...m, [h.id]: days };
    });
    const revert = () => {
      toast.error("Couldn't save. Check your connection and try again.");
      setChecks((m) => {
        const days = { ...(m[h.id] ?? {}) };
        if (before) days[d] = before;
        else delete days[d];
        return { ...m, [h.id]: days };
      });
    };
    setCheck(h.id, d, c).then((ok) => !ok && revert(), revert);
    if (undo !== undefined) {
      const prev = undo;
      toast(c && isDone(c) ? `${h.emoji ?? "✅"} ${h.title} done` : c?.status === "skip" ? `${h.title}: rest day` : `${h.title} updated`, {
        action: { label: "Undo", onClick: () => write(h, d, prev) },
      });
    }
  }

  useEffect(() => {
    if (day !== today || goalN === 0) return;
    if (doneN === goalN && !celebrated.current) {
      celebrated.current = true;
      confetti({ particleCount: 140, spread: 80, origin: { y: 0.3 }, colors: ["#ee46bc", "#7a5af8", "#465fff", "#12b76a", "#f79009"] });
      toast.success("Perfect day! Everything done 🎉");
    }
    if (doneN < goalN) celebrated.current = false;
  }, [doneN, goalN, day, today]);

  function tap(h: Habit) {
    const c = checks[h.id]?.[day];
    if (isDone(c)) return write(h, day, null, c ?? null);
    if (!tapsCount(h)) return write(h, day, { status: "done", count: h.target > 1 ? h.target : null, note: c?.note ?? null }, c ?? null);
    const next = (c?.status === "partial" ? Number(c.count ?? 0) : 0) + 1;
    if (next >= h.target) write(h, day, { status: "done", count: h.target, note: c?.note ?? null }, c ?? null);
    else write(h, day, { status: "partial", count: next, note: c?.note ?? null });
  }

  const groups = TIMES.map((t) => ({ ...t, list: due.filter((h) => h.time_of_day === t.id).sort((a, b) => Number(isDone(checks[a.id]?.[day])) - Number(isDone(checks[b.id]?.[day])) || a.sort - b.sort) })).filter((g) => g.list.length);
  // put the current part of the day first
  if (part) groups.sort((a, b) => Number(b.id === part) - Number(a.id === part));

  const detailHabit = habits.find((h) => h.id === detail) ?? null;

  return (
    <div className="pb-24">
      <Toaster position="bottom-center" richColors offset={90} />

      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl p-5 text-white shadow-lg" style={{ background: "linear-gradient(135deg,#7a5af8 0%,#ee46bc 60%,#f79009 130%)" }}>
        <div className="pointer-events-none absolute -right-10 -top-10 size-44 rounded-full bg-white/10" />
        <div className="flex items-center gap-4">
          <Ring size={96} stroke={10} value={goalN ? doneN / goalN : 0} color="#fff" track="rgba(255,255,255,.25)">
            <span className="text-2xl font-bold tabular-nums">{doneN}<span className="text-base font-medium opacity-80">/{goalN}</span></span>
          </Ring>
          <div className="min-w-0">
            <p className="text-sm opacity-90">{day === today ? "Today" : fmt(day, { weekday: "long", day: "numeric", month: "short" })}</p>
            <h1 className="m-0 text-2xl font-bold !text-white">{goalN === 0 ? "Nothing due" : doneN === goalN ? "All done! 🎉" : `${goalN - doneN} to go`}</h1>
            <p className="mt-1 flex items-center gap-1 text-sm opacity-90"><Sparkles className="size-4" /> {perfectDays} perfect day{perfectDays === 1 ? "" : "s"} this month</p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-7 gap-1">
          {week.map(({ d, pct, any }, i) => (
            <button key={d} type="button" data-variant="ghost" disabled={d > today} onClick={() => setDay(d)} className={cn("flex flex-col items-center gap-1 rounded-2xl py-1.5 disabled:opacity-40", d === day && "bg-white/20")}>
              <span className="text-[11px] opacity-90">{WEEKDAY_SHORT[i]}</span>
              <Ring size={34} stroke={4} value={any ? pct : 0} color="#fff" track="rgba(255,255,255,.25)">
                {pct === 1 && any ? <Check className="size-4" strokeWidth={3} /> : <span className="text-xs font-semibold">{Number(d.slice(8))}</span>}
              </Ring>
            </button>
          ))}
        </div>
      </section>

      {missTwice.length > 0 && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-3 rounded-2xl border border-[#f79009]/30 bg-[#f79009]/10 p-3 text-sm" style={{ whiteSpace: "normal" }}>
          <b>Never miss twice.</b> You missed {missTwice.slice(0, 2).map((h) => h.title).join(" and ")}{missTwice.length > 2 ? ` and ${missTwice.length - 2} more` : ""} yesterday. Doing it today keeps you on track.
        </motion.div>
      )}

      <div className="mt-5 flex items-center justify-between">
        <h2 className="m-0 text-lg font-bold">{day === today ? "Today's habits" : `Habits on ${fmt(day, { weekday: "short", day: "numeric" })}`}</h2>
        <button type="button" data-variant="hero" onClick={() => setEditing(blankHabit())} className="flex h-10 items-center gap-1 rounded-full bg-[#ee46bc] px-4 text-sm font-semibold text-white shadow-sm"><Plus className="size-4" /> New habit</button>
      </div>

      {active.length === 0 && (
        <div className="mt-4 rounded-2xl border border-dashed p-6 text-center">
          <p className="text-4xl">🌱</p>
          <p className="mt-2 font-semibold">Start with one small habit</p>
          <p className="mt-1 text-sm text-muted-foreground" style={{ whiteSpace: "normal" }}>Small and daily beats big and rare. Tap New habit and pick an idea or write your own.</p>
        </div>
      )}

      {groups.map((g) => (
        <section key={g.id} className="mt-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g.emoji} {g.label}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <AnimatePresence initial={false}>
              {g.list.map((h) => (
                <HabitRow key={h.id} h={h} day={day} today={today} days={checks[h.id]} onTap={() => tap(h)} onOpen={() => setDetail(h.id)} />
              ))}
            </AnimatePresence>
          </div>
        </section>
      ))}

      {other.length > 0 && (
        <section className="mt-5">
          <button type="button" data-variant="ghost" onClick={() => setShowOther((v) => !v)} className="flex items-center gap-1 text-sm font-semibold text-muted-foreground">
            <ChevronDown className={cn("size-4 transition-transform", showOther && "rotate-180")} /> Not due {day === today ? "today" : "this day"} ({other.length})
          </button>
          {showOther && (
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {other.map((h) => <HabitRow key={h.id} h={h} day={day} today={today} days={checks[h.id]} onTap={() => tap(h)} onOpen={() => setDetail(h.id)} muted />)}
            </div>
          )}
        </section>
      )}

      {paused.length > 0 && (
        <section className="mt-5">
          <button type="button" data-variant="ghost" onClick={() => setShowPaused((v) => !v)} className="flex items-center gap-1 text-sm font-semibold text-muted-foreground">
            <Pause className="size-4" /> Paused ({paused.length})
          </button>
          {showPaused && (
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {paused.map((h) => (
                <button key={h.id} type="button" data-variant="ghost" onClick={() => setDetail(h.id)} className="flex items-center gap-3 rounded-2xl border bg-card p-3 text-left opacity-70">
                  <span className="text-2xl">{h.emoji ?? "⭐"}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">{h.title}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {detailHabit && (
        <HabitDetail
          key={detailHabit.id}
          h={detailHabit}
          today={today}
          day={day}
          days={checks[detailHabit.id] ?? {}}
          onClose={() => setDetail(null)}
          onWrite={(d, c) => write(detailHabit, d, c)}
          onEdit={() => { setEditing(detailHabit); setDetail(null); }}
          onArchived={(a) => setHabits((l) => l.map((x) => (x.id === detailHabit.id ? { ...x, archived: a } : x)))}
          onDeleted={() => { setHabits((l) => l.filter((x) => x.id !== detailHabit.id)); setDetail(null); }}
        />
      )}
      {editing && (
        <HabitEditor
          key={editing.id || "new"}
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={(h) => setHabits((l) => (l.some((x) => x.id === h.id) ? l.map((x) => (x.id === h.id ? h : x)) : [...l, h]))}
        />
      )}
    </div>
  );
}

function HabitRow({ h, day, today, days, onTap, onOpen, muted }: { h: Habit; day: string; today: string; days?: Record<string, CheckT>; onTap: () => void; onOpen: () => void; muted?: boolean }) {
  const c = days?.[day];
  const done = isDone(c);
  const skip = c?.status === "skip";
  const col = habitColour(h);
  const p = progress(h, c);
  const st = streaks(h, days, today);
  const wk = isWeekly(h) ? weekDone(days, day) : null;
  return (
    <motion.div layout initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className={cn("flex items-center gap-3 rounded-2xl border bg-card p-3 shadow-xs", muted && "opacity-70")} style={done ? { background: `color-mix(in srgb, ${col} 9%, var(--card))`, borderColor: `color-mix(in srgb, ${col} 30%, transparent)` } : undefined}>
      <button type="button" data-variant="ghost" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`Open ${h.title}`}>
        <span className="flex size-11 flex-none items-center justify-center rounded-2xl text-2xl" style={{ background: `color-mix(in srgb, ${col} 15%, transparent)` }}>{h.emoji ?? "⭐"}</span>
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate font-semibold", done && "text-muted-foreground line-through decoration-2")} style={done ? { textDecorationColor: col } : undefined}>{h.title}</span>
          <span className="flex items-center gap-2 text-xs text-muted-foreground">
            {skip ? <span>Rest day</span> : c?.status === "partial" ? <span style={{ color: col }} className="font-semibold">{fmtNum(Number(c.count))} / {fmtNum(h.target)} {h.unit ?? ""}</span> : <span className="truncate">{wk != null ? `${wk} of ${h.times_per_week} this week` : goalLabel(h)}</span>}
            {st.current > 0 && <span className="flex flex-none items-center gap-0.5 font-semibold text-[#f79009]"><Flame className="size-3.5" />{st.current}{st.unit === "week" ? "w" : ""}</span>}
          </span>
        </span>
      </button>
      <button type="button" data-variant="ghost" onClick={onOpen} className="hidden rounded-full p-1.5 text-muted-foreground hover:bg-muted sm:block" aria-label="More"><MoreHorizontal className="size-4" /></button>
      <motion.button type="button" data-variant="ghost" whileTap={{ scale: 0.85 }} onClick={onTap} disabled={skip} aria-label={done ? `Undo ${h.title}` : `Tick ${h.title}`} className="relative flex-none disabled:opacity-40">
        <Ring size={46} stroke={4} value={p} color={col} track={`color-mix(in srgb, ${col} 18%, transparent)`}>
          <motion.span key={String(done)} initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 18 }} className="flex size-9 items-center justify-center rounded-full" style={done ? { background: col, color: "#fff" } : { color: col }}>
            {done ? <Check className="size-5" strokeWidth={3} /> : tapsCount(h) ? <Plus className="size-5" /> : <Check className="size-5 opacity-30" />}
          </motion.span>
        </Ring>
      </motion.button>
    </motion.div>
  );
}

