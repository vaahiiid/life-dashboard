"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { toast, Toaster } from "sonner";
import confetti from "canvas-confetti";
import { ArrowLeft, Check, Clock, Dumbbell, Flame, MoreHorizontal, Play, Plus, Timer, Trash2, Trophy, X } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { addExercise, addSet, deleteSet, finishSession, patchSet, patchWorkout, removeExerciseFromSession, removeSession, startSession } from "@/app/workouts/actions";
import { BENCHMARK_WODS, e1rm, fmtSeconds, KIND, KINDS, MUSCLE, setVolume, WOD_TYPES, wodValue, type Exercise, type SetRow, type Workout } from "@/lib/gym";
import { cn } from "@/lib/utils";
import { ExercisePicker } from "./exercise-picker";

type Prev = Record<string, { set_no: number; weight_kg: number | null; reps: number | null; seconds: number | null; distance_m: number | null }[]>;

const RPE_TEXT: Record<number, string> = { 1: "Very easy", 2: "Easy", 3: "Easy", 4: "Comfortable", 5: "Steady", 6: "Hard-ish", 7: "Hard", 8: "Very hard", 9: "Nearly max", 10: "All out" };

export function SessionLogger({ workout, initialSets, exercises: allExercises, previous, bests, wodBests }: {
  workout: Workout; initialSets: SetRow[]; exercises: Exercise[]; previous: Prev; bests: Record<string, number>; wodBests: Record<string, { score: string; day: string; value: number }>;
}) {
  const router = useRouter();
  const [w, setW] = useState(workout);
  const [sets, setSets] = useState(initialSets);
  const [exercises, setExercises] = useState(allExercises);
  const [picker, setPicker] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [rest, setRest] = useState<{ until: number; total: number } | null>(null);
  const [, start] = useTransition();
  const best = useRef({ ...bests });

  // Server data after a refresh: add rows we don't have yet, keep what's being typed here.
  useEffect(() => {
    setSets((prev) => {
      const have = new Set(prev.map((s) => s.id));
      const gone = new Set(initialSets.map((s) => s.id));
      const keep = prev.filter((s) => gone.has(s.id) || s.id.startsWith("tmp"));
      return [...keep, ...initialSets.filter((s) => !have.has(s.id))];
    });
  }, [initialSets]);

  const exById = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const blocks = useMemo(() => {
    const m = new Map<string, { exercise_id: string; position: number; sets: SetRow[] }>();
    for (const s of [...sets].sort((a, b) => a.position - b.position || a.set_no - b.set_no)) {
      const b = m.get(s.exercise_id) ?? { exercise_id: s.exercise_id, position: s.position, sets: [] };
      b.sets.push(s);
      m.set(s.exercise_id, b);
    }
    return [...m.values()].sort((a, b) => a.position - b.position);
  }, [sets]);

  const started = !!w.started_at;
  const kind = KIND[w.kind] ?? KIND.gym;
  const doneSets = sets.filter((s) => s.done && !s.warmup);
  const volume = sets.reduce((a, s) => a + setVolume(s), 0);
  const showWod = w.kind === "crossfit" || !!w.wod_name || !!w.wod_score;

  function change(id: string, p: Partial<SetRow>) {
    setSets((l) => l.map((s) => (s.id === id ? { ...s, ...p } : s)));
  }
  function saveWorkout(p: Partial<Workout>) {
    setW((x) => ({ ...x, ...p }));
    start(() => patchWorkout(w.id, p as never));
  }

  function tick(s: SetRow) {
    const done = !s.done;
    change(s.id, { done });
    start(() => patchSet(s.id, { done, weight_kg: s.weight_kg, reps: s.reps, seconds: s.seconds, distance_m: s.distance_m }));
    if (!done) return;
    navigator.vibrate?.(30);
    const secs = Number(localStorage.getItem("ld-rest") ?? 90);
    if (secs > 0) setRest({ until: Date.now() + secs * 1000, total: secs });
    const est = e1rm(Number(s.weight_kg), Number(s.reps));
    const prevBest = best.current[s.exercise_id] ?? 0;
    if (est && !s.warmup && prevBest > 0 && est > prevBest) {
      best.current[s.exercise_id] = est;
      confetti({ particleCount: 70, spread: 60, origin: { y: 0.7 }, colors: ["#f79009", "#eab308", "#12b76a"] });
      toast.success(`New personal best on ${exById.get(s.exercise_id)?.name}! Estimated 1-rep max ${est} kg`, { icon: "🏆" });
    } else if (est && prevBest === 0) best.current[s.exercise_id] = est;
  }

  async function more(exerciseId: string, position: number) {
    const block = blocks.find((b) => b.exercise_id === exerciseId);
    const last = block?.sets[block.sets.length - 1];
    const row = await addSet(w.id, exerciseId, position, (last?.set_no ?? 0) + 1, last ?? {});
    if (row) setSets((l) => [...l, row]);
  }

  async function pick(ids: string[]) {
    setPicker(false);
    let pos = blocks.length ? Math.max(...blocks.map((b) => b.position)) + 1 : 0;
    if (!started && !w.done) {
      await startSession(w.id);
      setW((x) => ({ ...x, started_at: new Date().toISOString() }));
    }
    for (const id of ids) {
      if (blocks.some((b) => b.exercise_id === id)) continue;
      const rows = await addExercise(w.id, id, pos++);
      setSets((l) => [...l, ...rows]);
    }
  }

  function begin() {
    setW((x) => ({ ...x, started_at: new Date().toISOString() }));
    start(async () => {
      await startSession(w.id);
      router.refresh();
    });
  }

  return (
    <div className="pb-28">
      <Toaster position="top-center" richColors offset={16} />

      {/* Header */}
      <div className="mb-4 flex items-center gap-2">
        <Link href="/workouts" className="flex size-10 items-center justify-center rounded-full border" aria-label="Back to Gym"><ArrowLeft className="size-5" /></Link>
        <div className="min-w-0 flex-1">
          <input
            defaultValue={w.notes ?? ""}
            onBlur={(e) => e.target.value !== (w.notes ?? "") && saveWorkout({ notes: e.target.value || null })}
            placeholder={`${kind.label} session`}
            aria-label="Session name"
            className="w-full !h-auto !border-0 !bg-transparent !p-0 text-2xl font-bold !shadow-none !ring-0"
          />
          <p className="text-sm text-muted-foreground">{new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${w.day}T12:00:00Z`))}</p>
        </div>
        {started && !w.done && <Elapsed since={w.started_at!} />}
        {w.done && <span className="rounded-full bg-[#12b76a] px-3 py-1 text-xs font-semibold text-white">Finished</span>}
      </div>

      <div className="mb-4 flex gap-2">
        {KINDS.map((k) => (
          <button key={k.id} type="button" data-variant="ghost" onClick={() => saveWorkout({ kind: k.id })} className="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm" style={w.kind === k.id ? { background: k.color, borderColor: k.color, color: "#fff", fontWeight: 600 } : undefined}>
            {k.emoji} {k.label}
          </button>
        ))}
      </div>

      {!started && !w.done && (
        <motion.button type="button" data-variant="hero" whileTap={{ scale: 0.97 }} onClick={begin} className="mb-4 flex h-16 w-full items-center justify-center gap-3 rounded-2xl text-lg font-bold text-white shadow-lg" style={{ background: `linear-gradient(135deg, ${kind.color}, #465fff)` }}>
          <Play className="size-6 fill-white" /> Start workout
          {w.template.length > 0 && <span className="text-sm font-medium text-white/80">· {w.template.length} exercises ready</span>}
        </motion.button>
      )}

      {/* Stats strip */}
      {(started || w.done) && (
        <div className="mb-4 grid grid-cols-3 gap-2">
          {[
            { label: "Sets done", v: String(doneSets.length), icon: Check },
            { label: "Volume", v: `${Math.round(volume).toLocaleString("en-GB")} kg`, icon: Dumbbell },
            { label: "Exercises", v: String(blocks.length), icon: Flame },
          ].map((x) => (
            <div key={x.label} className="rounded-2xl border bg-card p-3 text-center">
              <x.icon className="mx-auto size-4 text-muted-foreground" />
              <motion.p key={x.v} initial={{ scale: 0.9 }} animate={{ scale: 1 }} className="mt-1 text-lg font-bold tabular-nums">{x.v}</motion.p>
              <p className="text-xs text-muted-foreground">{x.label}</p>
            </div>
          ))}
        </div>
      )}

      {showWod && <WodCard w={w} onSave={saveWorkout} wodBests={wodBests} />}

      {/* Exercises */}
      <div className="grid gap-4">
        <AnimatePresence initial={false}>
          {blocks.map((b) => {
            const ex = exById.get(b.exercise_id);
            if (!ex) return null;
            return (
              <ExerciseBlock
                key={b.exercise_id}
                ex={ex}
                sets={b.sets}
                prev={previous[b.exercise_id] ?? []}
                best={best.current[b.exercise_id]}
                onChange={change}
                onTick={tick}
                onAdd={() => more(b.exercise_id, b.position)}
                onDeleteSet={(id) => { setSets((l) => l.filter((s) => s.id !== id)); start(() => deleteSet(id)); }}
                onRemove={() => { setSets((l) => l.filter((s) => s.exercise_id !== b.exercise_id)); start(() => removeExerciseFromSession(w.id, b.exercise_id)); }}
              />
            );
          })}
        </AnimatePresence>
      </div>

      <button type="button" data-variant="ghost" onClick={() => setPicker(true)} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed py-4 font-semibold text-[#12a26b]">
        <Plus className="size-5" /> Add exercise
      </button>
      {!showWod && (
        <button type="button" data-variant="ghost" onClick={() => saveWorkout({ wod_type: "for_time" })} className="mt-2 w-full rounded-2xl py-2 text-sm text-muted-foreground underline-offset-4 hover:underline">
          + Add a WOD score (CrossFit)
        </button>
      )}

      {w.done && (
        <div className="mt-5 rounded-2xl border p-4">
          <p className="text-sm font-semibold">How it felt</p>
          <p className="text-sm text-muted-foreground">{w.rpe ? `${w.rpe}/10 · ${RPE_TEXT[w.rpe]}` : "Not rated"}{w.duration_min ? ` · ${w.duration_min} min` : ""}</p>
          {w.comment && <p className="mt-2 text-sm" style={{ whiteSpace: "pre-wrap" }}>{w.comment}</p>}
        </div>
      )}

      <DeleteSession onDelete={() => start(async () => { await removeSession(w.id); router.push("/workouts"); })} />

      {/* Sticky finish bar */}
      {started && !w.done && (
        <div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-30 px-4 pb-2 md:bottom-4 md:left-auto md:right-6 md:w-96">
          <motion.button type="button" data-variant="hero" whileTap={{ scale: 0.97 }} onClick={() => setFinishing(true)} className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#12b76a] text-lg font-bold text-white shadow-xl">
            <Check className="size-5" /> Finish workout
          </motion.button>
        </div>
      )}

      <RestTimer rest={rest} onChange={setRest} />
      <ExercisePicker open={picker} multi exercises={exercises} onClose={() => setPicker(false)} onPick={pick} onCreated={(e) => setExercises((l) => [...l, e])} />
      <FinishSheet
        open={finishing}
        onClose={() => setFinishing(false)}
        summary={{ sets: doneSets.length, volume, exercises: blocks.length, minutes: w.started_at ? Math.max(1, Math.round((Date.now() - new Date(w.started_at).getTime()) / 60000)) : null }}
        onFinish={(rpe, comment) => {
          setFinishing(false);
          confetti({ particleCount: 140, spread: 90, origin: { y: 0.4 } });
          setW((x) => ({ ...x, done: true, rpe, comment }));
          start(async () => {
            await finishSession(w.id, { rpe, comment });
            toast.success("Workout saved. Great work! 💪");
            setTimeout(() => router.push("/workouts"), 1200);
          });
        }}
      />
    </div>
  );
}

function Elapsed({ since }: { since: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="flex items-center gap-1 rounded-full bg-[#12b76a]/12 px-3 py-1.5 text-sm font-semibold tabular-nums text-[#12a26b]">
      <Clock className="size-4" /> {now == null ? "0:00" : fmtSeconds(Math.max(0, (now - new Date(since).getTime()) / 1000))}
    </span>
  );
}

function ExerciseBlock({ ex, sets, prev, best, onChange, onTick, onAdd, onDeleteSet, onRemove }: {
  ex: Exercise; sets: SetRow[]; prev: Prev[string]; best?: number;
  onChange: (id: string, p: Partial<SetRow>) => void; onTick: (s: SetRow) => void; onAdd: () => void; onDeleteSet: (id: string) => void; onRemove: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const m = MUSCLE[ex.muscle];
  const cols = ex.measure === "weight_reps" ? ["kg", "Reps"] : ex.measure === "reps" ? ["Reps"] : ex.measure === "time" ? ["Time"] : ["Metres"];
  const prevText = (k: number) => {
    const p = prev[k];
    if (!p) return "–";
    if (ex.measure === "weight_reps") return p.weight_kg != null && p.reps != null ? `${Number(p.weight_kg)} × ${p.reps}` : "–";
    if (ex.measure === "reps") return p.reps != null ? `${p.reps}` : "–";
    if (ex.measure === "time") return p.seconds != null ? fmtSeconds(p.seconds) : "–";
    return p.distance_m != null ? `${Number(p.distance_m)} m` : "–";
  };
  return (
    <motion.section layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} className="overflow-hidden rounded-2xl border bg-card shadow-xs">
      <div className="flex items-center gap-3 px-4 pt-3">
        <span className="h-8 w-1.5 rounded-full" style={{ background: m?.color }} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold" style={{ color: m?.color }}>{ex.name}</p>
          <p className="text-xs text-muted-foreground">{m?.label}{best ? ` · best est. 1RM ${best} kg` : ""}</p>
        </div>
        <button type="button" data-variant="ghost" onClick={() => setMenu(!menu)} aria-label="More" className="flex size-9 items-center justify-center rounded-full hover:bg-muted"><MoreHorizontal className="size-5" /></button>
      </div>
      {menu && (
        <div className="mx-4 mt-2 flex gap-2">
          <button type="button" data-variant="ghost" onClick={onRemove} className="flex items-center gap-1 rounded-full border border-[#f04438]/40 px-3 py-1 text-sm text-[#f04438]"><Trash2 className="size-3.5" /> Remove exercise</button>
        </div>
      )}
      <div className="mt-2 px-2 pb-2">
        <div className={cn("grid items-center gap-2 px-2 py-1 text-xs font-medium text-muted-foreground", cols.length === 2 ? "grid-cols-[32px_1fr_72px_64px_44px]" : "grid-cols-[32px_1fr_96px_44px]")}>
          <span>Set</span><span>Previous</span>{cols.map((c) => <span key={c} className="text-center">{c}</span>)}<span className="text-center">✓</span>
        </div>
        <AnimatePresence initial={false}>
          {sets.map((s, k) => (
            <motion.div
              key={s.id}
              layout
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto", backgroundColor: s.done ? "rgba(18,183,106,.13)" : "rgba(0,0,0,0)" }}
              exit={{ opacity: 0, height: 0 }}
              className={cn("group grid items-center gap-2 rounded-xl px-2 py-1.5", cols.length === 2 ? "grid-cols-[32px_1fr_72px_64px_44px]" : "grid-cols-[32px_1fr_96px_44px]")}
            >
              <button type="button" data-variant="ghost" onClick={() => onChange(s.id, { warmup: !s.warmup })} onDoubleClick={() => onDeleteSet(s.id)} title="Tap: warm-up on/off" className={cn("flex size-7 items-center justify-center rounded-lg text-sm font-bold", s.warmup ? "bg-[#f79009]/15 text-[#b54708]" : "bg-muted")}>
                {s.warmup ? "W" : k + 1 - sets.slice(0, k).filter((x) => x.warmup).length}
              </button>
              <button type="button" data-variant="ghost" className="truncate text-left text-sm text-muted-foreground" onClick={() => {
                const p = prev[k];
                if (p) onChange(s.id, { weight_kg: p.weight_kg, reps: p.reps, seconds: p.seconds, distance_m: p.distance_m });
              }} title="Tap to copy">{prevText(k)}</button>
              {ex.measure === "weight_reps" && (
                <>
                  <NumBox value={s.weight_kg} placeholder={prev[k]?.weight_kg != null ? String(Number(prev[k].weight_kg)) : "kg"} onCommit={(v) => { onChange(s.id, { weight_kg: v }); patchSet(s.id, { weight_kg: v }); }} decimal />
                  <NumBox value={s.reps} placeholder={prev[k]?.reps != null ? String(prev[k].reps) : "reps"} onCommit={(v) => { onChange(s.id, { reps: v }); patchSet(s.id, { reps: v }); }} />
                </>
              )}
              {ex.measure === "reps" && <NumBox value={s.reps} placeholder={prev[k]?.reps != null ? String(prev[k].reps) : "reps"} onCommit={(v) => { onChange(s.id, { reps: v }); patchSet(s.id, { reps: v }); }} />}
              {ex.measure === "time" && <TimeBox value={s.seconds} onCommit={(v) => { onChange(s.id, { seconds: v }); patchSet(s.id, { seconds: v }); }} />}
              {ex.measure === "distance" && <NumBox value={s.distance_m} placeholder="m" onCommit={(v) => { onChange(s.id, { distance_m: v }); patchSet(s.id, { distance_m: v }); }} />}
              <motion.button type="button" data-variant="ghost" whileTap={{ scale: 0.85 }} onClick={() => onTick(s)} aria-label={s.done ? "Untick set" : "Tick set"} className={cn("mx-auto flex size-9 items-center justify-center rounded-xl border-2 transition-colors", s.done ? "border-[#12b76a] bg-[#12b76a] text-white" : "border-muted-foreground/30")}>
                <Check className="size-5" />
              </motion.button>
            </motion.div>
          ))}
        </AnimatePresence>
        <div className="mt-1 flex items-center justify-between px-2">
          <button type="button" data-variant="ghost" onClick={onAdd} className="flex flex-none items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold text-[#12a26b] hover:bg-[#12b76a]/10"><Plus className="size-4" /> Add set</button>
          <span className="text-right text-[11px] text-muted-foreground" style={{ whiteSpace: "normal" }}>Tap set number for warm-up · double-tap to delete</span>
        </div>
      </div>
    </motion.section>
  );
}

/** A number box you can clear and retype; saves when you leave it. */
function NumBox({ value, placeholder, onCommit, decimal = false }: { value: number | null; placeholder: string; onCommit: (v: number | null) => void; decimal?: boolean }) {
  const [text, setText] = useState(value == null ? "" : String(Number(value)));
  useEffect(() => setText(value == null ? "" : String(Number(value))), [value]);
  return (
    <input
      type="text"
      inputMode={decimal ? "decimal" : "numeric"}
      value={text}
      placeholder={placeholder}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setText(e.target.value.replace(decimal ? /[^0-9.,]/g : /[^0-9]/g, "").slice(0, 7))}
      onBlur={() => {
        const n = text === "" ? null : Number(text.replace(",", "."));
        if ((n ?? null) !== (value == null ? null : Number(value))) onCommit(n != null && Number.isFinite(n) ? n : null);
      }}
      className="!h-10 w-full !px-1 text-center text-base font-semibold tabular-nums placeholder:font-normal placeholder:text-muted-foreground/50"
    />
  );
}

function TimeBox({ value, onCommit }: { value: number | null; onCommit: (v: number | null) => void }) {
  const [text, setText] = useState(value == null ? "" : fmtSeconds(value));
  return (
    <input
      type="text"
      inputMode="numeric"
      value={text}
      placeholder="m:ss"
      onFocus={(e) => e.target.select()}
      onChange={(e) => setText(e.target.value.replace(/[^0-9:]/g, "").slice(0, 8))}
      onBlur={() => {
        const m = text.match(/^(\d+)(?::(\d{1,2}))?$/);
        onCommit(m ? (m[2] !== undefined ? Number(m[1]) * 60 + Number(m[2]) : Number(m[1])) : null);
      }}
      className="!h-10 w-full !px-1 text-center text-base font-semibold tabular-nums"
    />
  );
}

function RestTimer({ rest, onChange }: { rest: { until: number; total: number } | null; onChange: (r: { until: number; total: number } | null) => void }) {
  const [now, setNow] = useState(() => Date.now());
  const fired = useRef(false);
  useEffect(() => {
    if (!rest) return;
    fired.current = false;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [rest]);
  const left = rest ? Math.max(0, Math.ceil((rest.until - now) / 1000)) : 0;
  useEffect(() => {
    if (rest && left === 0 && !fired.current) {
      fired.current = true;
      navigator.vibrate?.([200, 100, 200]);
      toast("Rest over. Next set! 💪");
      setTimeout(() => onChange(null), 1500);
    }
  }, [left, rest, onChange]);

  return (
    <AnimatePresence>
      {rest && (
        <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} className="fixed inset-x-0 bottom-[calc(140px+env(safe-area-inset-bottom))] z-40 mx-auto w-[min(92vw,420px)] md:bottom-24">
          <div className="flex items-center gap-3 rounded-2xl bg-[#101828] p-3 text-white shadow-2xl">
            <div className="relative size-12 flex-none">
              <svg viewBox="0 0 36 36" className="size-full -rotate-90">
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="3.4" />
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="#5cf2a6" strokeWidth="3.4" strokeLinecap="round" strokeDasharray={`${(left / rest.total) * 97.4} 97.4`} style={{ transition: "stroke-dasharray .25s linear" }} />
              </svg>
              <Timer className="absolute inset-0 m-auto size-5" />
            </div>
            <div className="flex-1">
              <p className="text-xs text-white/60">Rest</p>
              <p className="text-2xl font-bold tabular-nums">{fmtSeconds(left)}</p>
            </div>
            <button type="button" data-variant="ghost" onClick={() => onChange({ until: rest.until - 15000, total: rest.total })} className="rounded-xl bg-white/10 px-3 py-2 text-sm font-semibold">−15</button>
            <button type="button" data-variant="ghost" onClick={() => onChange({ until: rest.until + 15000, total: rest.total + 15 })} className="rounded-xl bg-white/10 px-3 py-2 text-sm font-semibold">+15</button>
            <button type="button" data-variant="ghost" onClick={() => onChange(null)} aria-label="Skip rest" className="rounded-xl bg-white/10 p-2"><X className="size-5" /></button>
          </div>
          <div className="mt-1.5 flex justify-center gap-1.5">
            {[0, 60, 90, 120, 180].map((s) => (
              <button key={s} type="button" data-variant="ghost" onClick={() => { localStorage.setItem("ld-rest", String(s)); if (s === 0) onChange(null); else onChange({ until: Date.now() + s * 1000, total: s }); }} className="rounded-full bg-[#101828]/80 px-2.5 py-0.5 text-[11px] text-white/80 backdrop-blur">
                {s === 0 ? "Rest off" : `${s / 60 >= 1 && s % 60 === 0 ? `${s / 60} min` : `${s}s`}`}
              </button>
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function WodCard({ w, onSave, wodBests }: { w: Workout; onSave: (p: Partial<Workout>) => void; wodBests: Record<string, { score: string; day: string; value: number }> }) {
  const [score, setScore] = useState(w.wod_score ?? "");
  const type = WOD_TYPES.find((t) => t.id === (w.wod_type ?? "for_time")) ?? WOD_TYPES[0];
  const prevBest = w.wod_name ? wodBests[w.wod_name.toLowerCase()] : undefined;
  const mine = wodValue(w.wod_type, score);
  const isPr = prevBest && mine != null && type.better !== "none" && (type.better === "lower" ? mine < prevBest.value : mine > prevBest.value);
  return (
    <section className="mb-4 overflow-hidden rounded-2xl border shadow-xs">
      <div className="flex items-center gap-2 px-4 py-3 text-white" style={{ background: "linear-gradient(135deg,#f04438,#f79009)" }}>
        <Flame className="size-5" />
        <p className="font-bold">WOD</p>
        <input defaultValue={w.wod_name ?? ""} key={w.wod_name ?? ""} onBlur={(e) => e.target.value !== (w.wod_name ?? "") && onSave({ wod_name: e.target.value || null })} placeholder="Name, e.g. Fran" aria-label="WOD name" className="ml-auto !h-9 w-40 !border-white/30 !bg-white/15 text-right !text-white placeholder:!text-white/70" />
      </div>
      <div className="grid gap-3 bg-card p-4">
        <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
          {BENCHMARK_WODS.map((b) => (
            <button key={b.name} type="button" data-variant="ghost" onClick={() => onSave({ wod_name: b.name, wod_type: b.type, wod_description: b.text })} className={cn("flex-none rounded-full border px-3 py-1 text-xs font-medium", w.wod_name === b.name && "border-[#f04438] bg-[#f04438] text-white")}>{b.name}</button>
          ))}
        </div>
        <textarea defaultValue={w.wod_description ?? ""} key={w.wod_description ?? "d"} onBlur={(e) => e.target.value !== (w.wod_description ?? "") && onSave({ wod_description: e.target.value || null })} placeholder="What was the workout? e.g. 21-15-9 thrusters and pull-ups" rows={2} className="w-full text-sm" />
        <div className="flex flex-wrap gap-1.5">
          {WOD_TYPES.map((t) => (
            <button key={t.id} type="button" data-variant="ghost" onClick={() => onSave({ wod_type: t.id })} className={cn("rounded-full border px-3 py-1 text-xs", (w.wod_type ?? "for_time") === t.id && "border-foreground bg-foreground font-semibold text-background")}>{t.label}</button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <label className="flex-1">
            <span className="text-xs text-muted-foreground">Your score ({type.hint})</span>
            <input value={score} onChange={(e) => setScore(e.target.value.slice(0, 40))} onBlur={() => score !== (w.wod_score ?? "") && onSave({ wod_score: score || null })} placeholder={type.id === "for_time" ? "e.g. 6:42" : type.id === "amrap" ? "e.g. 14+3" : ""} className="mt-1 w-full !h-12 text-xl font-bold tabular-nums" />
          </label>
          <label className="flex flex-col items-center gap-1 text-xs font-semibold">
            Rx
            <Switch checked={!!w.wod_rx} onCheckedChange={(v) => onSave({ wod_rx: v })} />
          </label>
        </div>
        {prevBest && (
          <p className={cn("flex items-center gap-1.5 text-sm", isPr ? "font-semibold text-[#12a26b]" : "text-muted-foreground")}>
            <Trophy className="size-4" /> {isPr ? `New best! Previous best ${prevBest.score}` : `Your best: ${prevBest.score} (${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${prevBest.day}T12:00:00Z`))})`}
          </p>
        )}
      </div>
    </section>
  );
}

function FinishSheet({ open, onClose, summary, onFinish }: { open: boolean; onClose: () => void; summary: { sets: number; volume: number; exercises: number; minutes: number | null }; onFinish: (rpe: number | null, comment: string | null) => void }) {
  const [rpe, setRpe] = useState(7);
  const [comment, setComment] = useState("");
  return (
    <Drawer open={open} onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>
        <DrawerTitle className="m-0 text-2xl font-bold !text-foreground">Finish workout 🎉</DrawerTitle>
        <DrawerDescription className="mt-1 text-sm text-muted-foreground">Here&apos;s what you did.</DrawerDescription>
        <div className="mt-4 grid grid-cols-4 gap-2 text-center">
          {[["Time", summary.minutes ? `${summary.minutes} min` : "–"], ["Exercises", String(summary.exercises)], ["Sets", String(summary.sets)], ["Volume", `${Math.round(summary.volume).toLocaleString("en-GB")} kg`]].map(([k, v]) => (
            <div key={k} className="rounded-2xl bg-muted/60 p-2"><p className="text-base font-bold tabular-nums">{v}</p><p className="text-[11px] text-muted-foreground">{k}</p></div>
          ))}
        </div>
        <p className="mt-5 font-semibold">How hard was it? <span className="font-normal text-muted-foreground">{rpe}/10 · {RPE_TEXT[rpe]}</span></p>
        <Slider className="mt-2" color={rpe >= 9 ? "#f04438" : rpe >= 7 ? "#f79009" : "#12b76a"} min={1} max={10} step={1} value={[rpe]} onValueChange={([v]) => setRpe(v)} />
        <textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Notes for next time (optional): felt strong, shoulder a bit tight…" rows={3} className="mt-4 w-full" />
        <button type="button" data-variant="hero" onClick={() => onFinish(rpe, comment.trim() || null)} className="mt-4 h-14 w-full rounded-2xl bg-[#12b76a] text-lg font-bold text-white">Save workout</button>
        <button type="button" data-variant="ghost" onClick={onClose} className="mt-2 w-full py-2 text-sm text-muted-foreground">Keep going</button>
      </DrawerContent>
    </Drawer>
  );
}

function DeleteSession({ onDelete }: { onDelete: () => void }) {
  const [armed, setArmed] = useState(false);
  return (
    <button type="button" data-variant="ghost" onClick={() => { if (armed) onDelete(); else { setArmed(true); setTimeout(() => setArmed(false), 3000); } }} className="mt-8 flex w-full items-center justify-center gap-1.5 py-2 text-sm text-[#f04438]">
      <Trash2 className="size-4" /> {armed ? "Tap again to delete this session" : "Delete session"}
    </button>
  );
}


