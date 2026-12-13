"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { CalendarRange, ChevronLeft, ChevronRight, Copy, Dumbbell, Flame, ListChecks, Play, Plus, Trophy, Wand2 } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { copyLastWeek, createSession, fillWeekFromPlan } from "@/app/workouts/actions";
import { addDays } from "@/lib/dates";
import { KIND, KINDS, MUSCLE, type Exercise, type Workout } from "@/lib/gym";
import { cn } from "@/lib/utils";

export type SessionInfo = Workout & { setsDone: number; volume: number; exerciseIds: string[] };
export type Pr = { exercise_id: string; e1rm: number; weight: number; reps: number; day: string };

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const fmtDay = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

export function GymHome({ today, week, sessions, exercises, prs, wods, weeks, streak, hasPlan }: {
  today: string; week: string; sessions: SessionInfo[]; exercises: Exercise[]; prs: Pr[];
  wods: { name: string; score: string; day: string; rx: boolean | null }[]; weeks: { week: string; done: number }[]; streak: number; hasPlan: boolean;
}) {
  const router = useRouter();
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const [day, setDay] = useState(days.includes(today) ? today : week);
  const [adding, setAdding] = useState(false);
  const [pending, start] = useTransition();
  const exById = new Map(exercises.map((e) => [e.id, e]));

  const done = sessions.filter((s) => s.done).length;
  const volume = sessions.reduce((a, s) => a + s.volume, 0);
  const daySessions = sessions.filter((s) => s.day === day);
  const muscles = [...new Set(sessions.filter((s) => s.done).flatMap((s) => s.exerciseIds.map((id) => exById.get(id)?.muscle).filter(Boolean)))] as string[];
  const maxWeek = Math.max(1, ...weeks.map((w) => w.done));

  function newSession(kind: string, title: string, startNow: boolean) {
    setAdding(false);
    start(async () => {
      const id = await createSession({ day, kind, notes: title || null, start: startNow });
      if (id) router.push(`/workouts/${id}`);
    });
  }

  return (
    <div>
      {/* Hero */}
      <div className="relative mb-4 overflow-hidden rounded-3xl p-5 text-white shadow-lg" style={{ background: "linear-gradient(135deg,#12b76a 0%,#0ba5ec 60%,#465fff 100%)" }}>
        <motion.span className="absolute -right-12 -top-12 size-44 rounded-full bg-white/10" animate={{ scale: [1, 1.08, 1] }} transition={{ duration: 5, repeat: Infinity }} />
        <div className="relative flex items-center justify-between">
          <Link href={`/workouts?week=${addDays(week, -7)}`} className="flex size-9 items-center justify-center rounded-full bg-white/15" aria-label="Previous week"><ChevronLeft className="size-5" /></Link>
          <div className="text-center">
            <p className="text-sm text-white/80">{week === addDays(today, 0) || days.includes(today) ? "This week" : `Week of ${fmtDay(week, { day: "numeric", month: "short" })}`}</p>
            <p className="text-2xl font-bold">{done} of {sessions.length || 0} sessions</p>
          </div>
          <Link href={`/workouts?week=${addDays(week, 7)}`} className="flex size-9 items-center justify-center rounded-full bg-white/15" aria-label="Next week"><ChevronRight className="size-5" /></Link>
        </div>
        <div className="relative mt-4 grid grid-cols-7 gap-1.5">
          {days.map((d, i) => {
            const list = sessions.filter((s) => s.day === d);
            const did = list.some((s) => s.done);
            const on = d === day;
            return (
              <button key={d} type="button" data-variant="ghost" onClick={() => setDay(d)} className={cn("flex flex-col items-center gap-1 rounded-2xl py-2 text-white", on && "bg-white/20")}>
                <span className="text-[11px] text-white/80">{DOW[i]}</span>
                <motion.span
                  initial={false}
                  animate={{ scale: on ? 1.08 : 1 }}
                  className={cn("flex size-9 items-center justify-center rounded-full text-sm font-bold", did ? "bg-white text-[#12a26b]" : list.length ? "border-2 border-white" : "border border-white/30 text-white/70", d === today && !did && "ring-2 ring-yellow-300")}
                >
                  {did ? "✓" : fmtDay(d, { day: "numeric" })}
                </motion.span>
                <span className="h-3 text-[10px]">{list.length ? list.map((s) => KIND[s.kind]?.emoji).join("") : ""}</span>
              </button>
            );
          })}
        </div>
        <div className="relative mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-white/90">
          <span className="flex items-center gap-1"><Flame className="size-4" /> {streak} week streak</span>
          <span className="flex items-center gap-1"><Dumbbell className="size-4" /> {Math.round(volume).toLocaleString("en-GB")} kg lifted</span>
        </div>
      </div>

      {/* Selected day */}
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="m-0 text-lg font-bold">{day === today ? "Today" : fmtDay(day, { weekday: "long", day: "numeric", month: "short" })}</h2>
        <button type="button" data-variant="ghost" onClick={() => setAdding(true)} className="flex items-center gap-1 rounded-full bg-[#12b76a] px-3 py-1.5 text-sm font-semibold text-white"><Plus className="size-4" /> Log a session</button>
      </div>
      <div className="grid gap-3">
        {daySessions.length === 0 && (
          <div className="rounded-2xl border border-dashed p-6 text-center">
            <p className="text-3xl">😌</p>
            <p className="mt-1 text-sm text-muted-foreground">Rest day. Tap &quot;Log a session&quot; if you trained.</p>
          </div>
        )}
        {daySessions.map((s, i) => {
          const k = KIND[s.kind] ?? KIND.gym;
          const ids = s.exerciseIds.length ? s.exerciseIds : s.template.map((t) => t.exercise_id);
          const action = s.done ? "View" : s.started_at ? "Continue" : "Start";
          return (
            <motion.div key={s.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
              <Link href={`/workouts/${s.id}`} className="block overflow-hidden rounded-2xl border bg-card shadow-xs transition hover:shadow-md">
                <div className="flex items-center gap-3 p-4">
                  <span className="flex size-12 flex-none items-center justify-center rounded-2xl text-2xl" style={{ background: `color-mix(in srgb, ${k.color} 15%, transparent)` }}>{k.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{s.notes || `${k.label} session`}</p>
                    <p className="text-xs text-muted-foreground">
                      {s.done ? `Done${s.duration_min ? ` · ${s.duration_min} min` : ""}${s.setsDone ? ` · ${s.setsDone} sets` : ""}${s.volume ? ` · ${Math.round(s.volume).toLocaleString("en-GB")} kg` : ""}${s.wod_score ? ` · ${s.wod_name ?? "WOD"} ${s.wod_score}${s.wod_rx ? " Rx" : ""}` : ""}` : s.started_at ? "In progress" : `${k.label}${s.duration_min ? ` · ${s.duration_min} min planned` : ""}`}
                    </p>
                  </div>
                  <span className={cn("flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold", s.done ? "bg-[#12b76a]/12 text-[#12a26b]" : "bg-[#12b76a] text-white")}>
                    {!s.done && <Play className="size-3.5 fill-current" />}{action}
                  </span>
                </div>
                {ids.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 border-t px-4 py-2.5">
                    {ids.slice(0, 8).map((id) => {
                      const e = exById.get(id);
                      return e ? <span key={id} className="rounded-full px-2 py-0.5 text-xs font-medium" style={{ background: `color-mix(in srgb, ${MUSCLE[e.muscle]?.color} 14%, transparent)`, color: MUSCLE[e.muscle]?.color }}>{e.name}</span> : null;
                    })}
                    {ids.length > 8 && <span className="text-xs text-muted-foreground">+{ids.length - 8}</span>}
                  </div>
                )}
              </Link>
            </motion.div>
          );
        })}
      </div>

      {/* Week tools */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Link href="/workouts/plan" className="flex items-center gap-2 rounded-2xl border bg-card p-3 text-sm font-medium"><CalendarRange className="size-5 text-[#465fff]" /> My weekly plan</Link>
        <Link href="/workouts/exercises" className="flex items-center gap-2 rounded-2xl border bg-card p-3 text-sm font-medium"><ListChecks className="size-5 text-[#7a5af8]" /> My exercises</Link>
        <form action={fillWeekFromPlan}>
          <input type="hidden" name="week" value={week} />
          <button data-variant="ghost" disabled={!hasPlan} className="flex w-full items-center gap-2 rounded-2xl border bg-card p-3 text-left text-sm font-medium disabled:opacity-50"><Wand2 className="size-5 text-[#f79009]" /> Fill week from plan</button>
        </form>
        <form action={copyLastWeek}>
          <input type="hidden" name="week" value={week} />
          <button data-variant="ghost" className="flex w-full items-center gap-2 rounded-2xl border bg-card p-3 text-left text-sm font-medium"><Copy className="size-5 text-[#0ba5ec]" /> Copy last week</button>
        </form>
      </div>

      {/* Muscles this week */}
      {muscles.length > 0 && (
        <section className="mt-5 rounded-2xl border bg-card p-4">
          <h3 className="m-0 text-sm font-semibold">Worked this week</h3>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {muscles.map((m) => <span key={m} className="rounded-full px-2.5 py-1 text-xs font-semibold text-white" style={{ background: MUSCLE[m]?.color }}>{MUSCLE[m]?.label}</span>)}
          </div>
        </section>
      )}

      {/* 12 weeks */}
      <section className="mt-4 rounded-2xl border bg-card p-4">
        <h3 className="m-0 text-sm font-semibold">Sessions per week</h3>
        <div className="mt-3 flex h-28 items-end gap-1.5">
          {weeks.map((w, i) => (
            <div key={w.week} className="flex min-w-0 flex-1 flex-col items-center gap-1" title={`${fmtDay(w.week, { day: "numeric", month: "short" })}: ${w.done}`}>
              <span className="text-[10px] tabular-nums text-muted-foreground">{w.done || ""}</span>
              <motion.div className="w-full rounded-t-md" initial={{ height: 0 }} animate={{ height: `${Math.max(4, (w.done / maxWeek) * 80)}px` }} transition={{ delay: i * 0.03, type: "spring", stiffness: 90, damping: 16 }} style={{ background: w.week === week ? "#12b76a" : "color-mix(in srgb, #12b76a 45%, transparent)" }} />
              <span className={cn("whitespace-nowrap text-[9px] text-muted-foreground", (weeks.length - 1 - i) % 2 === 1 && "max-sm:invisible")}>{fmtDay(w.week, { day: "numeric", month: "numeric" })}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Records */}
      <section className="mt-4 rounded-2xl border bg-card p-4">
        <h3 className="m-0 flex items-center gap-2 text-sm font-semibold"><Trophy className="size-4 text-[#eab308]" /> Personal bests</h3>
        {prs.length === 0 && wods.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground" style={{ whiteSpace: "normal" }}>Log weights and reps in a session and your best lifts appear here. CrossFit WOD scores too.</p>
        ) : (
          <ul className="mt-2 grid gap-1.5">
            {prs.map((p) => {
              const e = exById.get(p.exercise_id);
              return (
                <li key={p.exercise_id} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-muted/50">
                  <span className="h-6 w-1 rounded-full" style={{ background: MUSCLE[e?.muscle ?? ""]?.color }} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{e?.name ?? "Exercise"}</span>
                  <span className="text-right text-sm"><strong className="tabular-nums">{p.weight} kg × {p.reps}</strong><span className="block text-[11px] text-muted-foreground">est. 1RM {p.e1rm} kg · {fmtDay(p.day, { day: "numeric", month: "short" })}</span></span>
                </li>
              );
            })}
            {wods.map((w) => (
              <li key={w.name} className="flex items-center gap-3 rounded-xl px-2 py-1.5">
                <span className="h-6 w-1 rounded-full bg-[#f04438]" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">🔥 {w.name}</span>
                <span className="text-right text-sm"><strong className="tabular-nums">{w.score}{w.rx ? " Rx" : ""}</strong><span className="block text-[11px] text-muted-foreground">{fmtDay(w.day, { day: "numeric", month: "short", year: "numeric" })}</span></span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <NewSessionSheet open={adding} onClose={() => setAdding(false)} onCreate={newSession} busy={pending} isToday={day === today} />
    </div>
  );
}

function NewSessionSheet({ open, onClose, onCreate, busy, isToday }: { open: boolean; onClose: () => void; onCreate: (kind: string, title: string, start: boolean) => void; busy: boolean; isToday: boolean }) {
  const [kind, setKind] = useState("gym");
  const [title, setTitle] = useState("");
  return (
    <Drawer open={open} onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>
        <DrawerTitle className="m-0 text-xl font-bold !text-foreground">Log a session</DrawerTitle>
        <DrawerDescription className="mt-1 text-sm text-muted-foreground">Pick the type, give it a name if you like, then add exercises.</DrawerDescription>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {KINDS.map((k) => (
            <button key={k.id} type="button" data-variant="ghost" onClick={() => setKind(k.id)} className="relative rounded-2xl border p-3 text-center">
              {kind === k.id && <motion.span layoutId="kind-on" className="absolute inset-0 rounded-2xl" style={{ background: `color-mix(in srgb, ${k.color} 15%, transparent)`, boxShadow: `inset 0 0 0 2px ${k.color}` }} />}
              <span className="relative block text-3xl">{k.emoji}</span>
              <span className="relative mt-1 block text-sm font-semibold">{k.label}</span>
            </button>
          ))}
        </div>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={kind === "crossfit" ? "e.g. Class WOD, Open 26.1" : kind === "gym" ? "e.g. Push day, Legs" : "e.g. 5k run, Swim"} className="mt-4 w-full" />
        <button type="button" data-variant="hero" disabled={busy} onClick={() => onCreate(kind, title, isToday)} className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#12b76a] text-lg font-bold text-white">
          <Play className="size-5 fill-white" /> {isToday ? "Start now" : "Add to this day"}
        </button>
      </DrawerContent>
    </Drawer>
  );
}
