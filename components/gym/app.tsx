"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ChevronLeft, ChevronRight, ChevronRight as Go, Dumbbell, Plus, Settings2, Trophy } from "lucide-react";
import { addDays } from "@/lib/dates";
import { KIND, MUSCLE, type Exercise } from "@/lib/gym";
import { fmtScore, movementsIn, rank, weekdayOf, WEEKDAYS, type PlanDay, type Score } from "@/lib/gym-scores";
import { cn } from "@/lib/utils";
import { LogSheet } from "./log-sheet";
import { MovementSheet } from "./movement-sheet";
import { PlanWeek } from "./plan-week";
import { Sparkline } from "./trend";

type Tab = "today" | "plan" | "progress";
const TABS: { id: Tab; label: string }[] = [
  { id: "today", label: "Log" },
  { id: "plan", label: "Weekly plan" },
  { id: "progress", label: "Progress" },
];
const fmtDay = (d: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
const fmtShort = (d: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

export function GymApp({ today, initialDay, initialTab, openMovement, exercises: ex0, scores: s0, plan: p0 }: {
  today: string; initialDay: string; initialTab: Tab; openMovement: string | null; exercises: Exercise[]; scores: Score[]; plan: PlanDay[];
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [day, setDay] = useState(initialDay);
  const [exercises, setExercises] = useState(ex0);
  const [scores, setScores] = useState(s0);
  const [plan, setPlan] = useState(p0);
  // Keep in step with the server after each save
  useEffect(() => setExercises(ex0), [ex0]);
  useEffect(() => setScores(s0), [s0]);
  useEffect(() => setPlan(p0), [p0]);

  const [logging, setLogging] = useState<{ start: string | null } | null>(null);
  const [viewing, setViewing] = useState<string | null>(openMovement);
  const exById = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);

  function changeTab(t: Tab) {
    setTab(t);
    const u = new URL(window.location.href);
    if (t === "today") u.searchParams.delete("tab"); else u.searchParams.set("tab", t);
    window.history.replaceState(null, "", u);
  }

  return (
    <div>
      {/* Tabs */}
      <div className="mb-4 grid grid-cols-3 gap-1 rounded-2xl bg-muted p-1">
        {TABS.map((t) => (
          <button key={t.id} type="button" data-variant="ghost" onClick={() => changeTab(t.id)} className="relative h-10 rounded-xl text-sm font-semibold">
            {tab === t.id && <motion.span layoutId="gym-tab" className="absolute inset-0 rounded-xl bg-card shadow-sm" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
            <span className={cn("relative", tab !== t.id && "text-muted-foreground")}>{t.label}</span>
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.15 }}>
          {tab === "today" && (
            <TodayTab today={today} day={day} setDay={setDay} plan={plan} exercises={exercises} scores={scores} exById={exById}
              onLog={(start) => setLogging({ start })} onView={setViewing} onPlan={() => changeTab("plan")} />
          )}
          {tab === "plan" && <PlanWeek plan={plan} exercises={exercises} todayWeekday={weekdayOf(today)} onPlanChange={setPlan} />}
          {tab === "progress" && <ProgressTab exercises={exercises} scores={scores} onView={setViewing} onLog={() => setLogging({ start: null })} />}
        </motion.div>
      </AnimatePresence>

      <LogSheet open={!!logging} onClose={() => setLogging(null)} day={day} exercises={exercises} scores={scores} startWith={logging?.start ?? null}
        onSaved={(s) => setScores((x) => [...x, s])} onExerciseCreated={(e) => setExercises((x) => [...x, e].sort((a, b) => a.name.localeCompare(b.name)))} />
      <MovementSheet ex={viewing ? exById.get(viewing) ?? null : null} scores={scores} onClose={() => setViewing(null)}
        onLog={(id) => { setViewing(null); setLogging({ start: id }); }} onRemoved={(id) => setScores((x) => x.filter((s) => s.id !== id))} />
    </div>
  );
}

function TodayTab({ today, day, setDay, plan, exercises, scores, exById, onLog, onView, onPlan }: {
  today: string; day: string; setDay: (d: string) => void; plan: PlanDay[]; exercises: Exercise[]; scores: Score[]; exById: Map<string, Exercise>;
  onLog: (start: string | null) => void; onView: (id: string) => void; onPlan: () => void;
}) {
  const wd = weekdayOf(day);
  const p = plan.find((x) => x.weekday === wd);
  const k = p ? KIND[p.kind] ?? KIND.gym : null;
  const moves = movementsIn(p?.notes ?? null, exercises);
  const logged = scores.filter((s) => s.day === day);
  const loggedIds = new Set(logged.map((s) => s.exercise_id));
  const [more, setMore] = useState(false);
  const long = (p?.notes ?? "").split("\n").length > 5 || (p?.notes ?? "").length > 220;

  // The score before this one for the same movement and type, to show the change
  const prev = (s: Score) => {
    const list = scores.filter((x) => x.exercise_id === s.exercise_id && x.kind === s.kind && (x.day < s.day || (x.day === s.day && x.created_at < s.created_at)));
    return list[list.length - 1];
  };

  return (
    <div>
      {/* Day switcher */}
      <div className="mb-3 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
        <button type="button" data-variant="ghost" onClick={() => setDay(addDays(day, -1))} aria-label="Previous day" className="flex size-9 items-center justify-center rounded-full border bg-card"><ChevronLeft className="size-5" /></button>
        <div className="text-center">
          <p className="truncate font-semibold">{day === today ? "Today" : day === addDays(today, -1) ? "Yesterday" : day === addDays(today, 1) ? "Tomorrow" : fmtDay(day)}</p>
          {day !== today ? <button type="button" data-variant="ghost" onClick={() => setDay(today)} className="text-xs font-medium text-[#0e9f5d]">Back to today</button> : <p className="text-xs text-muted-foreground">{fmtDay(day)}</p>}
        </div>
        <button type="button" data-variant="ghost" onClick={() => setDay(addDays(day, 1))} aria-label="Next day" className="flex size-9 items-center justify-center rounded-full border bg-card"><ChevronRight className="size-5" /></button>
      </div>

      {/* Plan for the day */}
      <div className="relative overflow-hidden rounded-3xl p-5 text-white shadow-lg" style={{ background: p ? `linear-gradient(135deg, ${k?.color} 0%, #0ba5ec 70%, #465fff 100%)` : "linear-gradient(135deg,#98a2b3,#667085)" }}>
        <motion.span className="absolute -right-10 -top-10 size-36 rounded-full bg-white/10" animate={{ scale: [1, 1.08, 1] }} transition={{ duration: 5, repeat: Infinity }} />
        <p className="relative text-sm font-medium text-white/85">{WEEKDAYS[wd - 1]}&apos;s plan</p>
        {p ? (
          <>
            <p className="relative mt-0.5 text-xl font-bold">{k?.emoji} {k?.label}</p>
            <p className={cn("relative mt-2 whitespace-pre-line text-[15px] leading-relaxed text-white/95", !more && long && "line-clamp-5")}>{p.notes}</p>
            {long && <button type="button" data-variant="ghost" onClick={() => setMore(!more)} className="relative mt-1 text-sm font-semibold text-white underline underline-offset-4">{more ? "Show less" : "Show all"}</button>}
            {moves.length > 0 && (
              <div className="relative mt-3">
                <p className="mb-1.5 text-xs font-medium text-white/80">Tap a movement to log it</p>
                <div className="flex flex-wrap gap-1.5">
                  {moves.map((m) => (
                    <motion.button key={m.id} type="button" data-variant="ghost" whileTap={{ scale: 0.95 }} onClick={() => onLog(m.id)}
                      className={cn("flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold", loggedIds.has(m.id) ? "bg-white text-[#0e9f5d]" : "bg-white/20 text-white backdrop-blur")}>
                      {loggedIds.has(m.id) ? "✓" : <Plus className="size-3.5" />} {m.name}
                    </motion.button>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <p className="relative mt-0.5 text-xl font-bold">😴 Rest day</p>
            <button type="button" data-variant="ghost" onClick={onPlan} className="relative mt-3 rounded-full bg-white/20 px-3 py-1.5 text-sm font-semibold text-white">Add a plan for {WEEKDAYS[wd - 1]}</button>
          </>
        )}
      </div>

      <motion.button type="button" data-variant="hero" whileTap={{ scale: 0.98 }} onClick={() => onLog(null)} className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-foreground text-lg font-semibold text-background shadow-lg">
        <Plus className="size-5" /> Log a score
      </motion.button>

      {/* What was logged */}
      <h2 className="mb-2 mt-6 text-base font-bold">{day === today ? "Logged today" : `Logged on ${fmtShort(day)}`}</h2>
      {logged.length === 0 ? (
        <div className="rounded-2xl border border-dashed p-5 text-center text-sm text-muted-foreground">
          <Dumbbell className="mx-auto mb-2 size-6 opacity-50" />
          Nothing yet. Pick a movement above or tap Log a score.
        </div>
      ) : (
        <ul className="grid gap-2">
          {[...logged].reverse().map((s) => {
            const e = exById.get(s.exercise_id);
            const before = prev(s);
            const up = before ? rank(s, e?.name ?? "") - rank(before, e?.name ?? "") : 0;
            return (
              <motion.li key={s.id} layout initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}>
                <button type="button" data-variant="ghost" onClick={() => onView(s.exercise_id)} className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border bg-card p-3 text-left">
                  <span className="flex size-10 items-center justify-center rounded-xl text-xs font-bold text-white" style={{ background: MUSCLE[e?.muscle ?? "full_body"]?.color }}>{(e?.name ?? "?").slice(0, 2).toUpperCase()}</span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{e?.name ?? "Movement"}</span>
                    <span className="block truncate text-sm text-muted-foreground">{fmtScore(s)}{before ? ` · last ${fmtScore(before)}` : " · first score"}</span>
                  </span>
                  {before && up !== 0 ? (
                    <span className={cn("rounded-full px-2 py-0.5 text-xs font-bold", up > 0 ? "bg-[#12b76a]/15 text-[#0e9f5d]" : "bg-muted text-muted-foreground")}>{up > 0 ? "▲ better" : "▼ lower"}</span>
                  ) : <Go className="size-4 text-muted-foreground" />}
                </button>
              </motion.li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function ProgressTab({ exercises, scores, onView, onLog }: { exercises: Exercise[]; scores: Score[]; onView: (id: string) => void; onLog: () => void }) {
  const rows = useMemo(() => {
    const by = new Map<string, Score[]>();
    for (const s of scores) by.set(s.exercise_id, [...(by.get(s.exercise_id) ?? []), s]);
    return [...by.entries()]
      .map(([id, list]) => {
        const e = exercises.find((x) => x.id === id);
        const last = list[list.length - 1];
        const same = list.filter((s) => s.kind === last.kind);
        const best = same.reduce((b, s) => (rank(s, e?.name ?? "") > rank(b, e?.name ?? "") ? s : b), same[0]);
        return { e, last, best, same, count: list.length };
      })
      .filter((r) => r.e)
      .sort((a, b) => b.last.created_at.localeCompare(a.last.created_at));
  }, [exercises, scores]);
  const days = new Set(scores.map((s) => s.day)).size;

  if (!rows.length) {
    return (
      <div className="rounded-3xl border border-dashed p-8 text-center">
        <Trophy className="mx-auto mb-2 size-8 text-amber-500" />
        <p className="font-semibold">Your progress shows here</p>
        <p className="mt-1 text-sm text-muted-foreground">Log a score for any movement and you&apos;ll get its trend chart.</p>
        <button type="button" data-variant="hero" onClick={onLog} className="mt-4 h-11 rounded-xl bg-[#12b76a] px-5 font-semibold text-white">Log your first score</button>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-3 grid grid-cols-3 gap-2">
        {[{ l: "Movements", v: rows.length }, { l: "Scores", v: scores.length }, { l: "Training days", v: days }].map((x) => (
          <div key={x.l} className="rounded-2xl border bg-card p-3 text-center"><p className="text-2xl font-bold tabular-nums">{x.v}</p><p className="text-xs text-muted-foreground">{x.l}</p></div>
        ))}
      </div>
      <ul className="grid gap-2">
        {rows.map(({ e, last, best, same }) => (
          <li key={e!.id}>
            <button type="button" data-variant="ghost" onClick={() => onView(e!.id)} className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border bg-card p-3 text-left">
              <span className="flex size-10 items-center justify-center rounded-xl text-xs font-bold text-white" style={{ background: MUSCLE[e!.muscle]?.color }}>{e!.name.slice(0, 2).toUpperCase()}</span>
              <span className="min-w-0">
                <span className="block truncate font-semibold">{e!.name}</span>
                <span className="block truncate text-xs text-muted-foreground">Last {fmtScore(last)} · {fmtShort(last.day)}</span>
                {best.id !== last.id && <span className="flex items-center gap-1 truncate text-xs text-muted-foreground"><Trophy className="size-3 text-amber-500" /> Best {fmtScore(best)}</span>}
              </span>
              {same.length > 1 ? <Sparkline kind={last.kind} points={same.map((s) => ({ day: s.day, value: s.value }))} className="h-9 w-20" /> : <Go className="size-4 text-muted-foreground" />}
            </button>
          </li>
        ))}
      </ul>
      <Link href="/workouts/exercises" className="mt-4 flex items-center justify-center gap-1.5 text-sm font-medium text-muted-foreground"><Settings2 className="size-4" /> Rename or hide movements</Link>
    </div>
  );
}
