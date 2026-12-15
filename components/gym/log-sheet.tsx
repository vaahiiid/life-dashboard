"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { motion } from "motion/react";
import confetti from "canvas-confetti";
import { toast } from "sonner";
import { Check, ChevronLeft, History, Plus, Search, Trophy } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { removeScore, saveExercise, saveScore } from "@/app/workouts/actions";
import { MUSCLE, MUSCLES, type Exercise } from "@/lib/gym";
import { defaultKind, fmtScore, keysOf, mainOf, METRIC_CHIPS, metricsOf, rankMetric, SCORE_KINDS, type MetricKey, type Metrics, type Score, type ScoreKind } from "@/lib/gym-scores";
import { cn } from "@/lib/utils";
import { Sparkline } from "./trend";

const fmtDate = (d: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
const toNum = (s: string) => {
  const n = Number(s.replace(",", "."));
  return s.trim() !== "" && Number.isFinite(n) ? n : null;
};

/**
 * Log one score, one question at a time:
 * 1. Which movement?  2. What did you do? (last score shown, with a one-tap "Same again").
 */
export function LogSheet({ open, onClose, day, exercises, scores, startWith, onSaved, onExerciseCreated }: {
  open: boolean; onClose: () => void; day: string; exercises: Exercise[]; scores: Score[]; startWith: string | null;
  onSaved: (s: Score) => void; onExerciseCreated: (e: Exercise) => void;
}) {
  const [exId, setExId] = useState<string | null>(startWith);
  useEffect(() => { if (open) setExId(startWith); }, [open, startWith]);
  const ex = exercises.find((e) => e.id === exId);

  return (
    <Drawer open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DrawerContent className="h-[90dvh]">
        {ex ? (
          <ScoreStep key={ex.id} ex={ex} day={day} scores={scores.filter((s) => s.exercise_id === ex.id)} onBack={() => setExId(null)} onSaved={(s) => { onSaved(s); onClose(); }} />
        ) : (
          <PickStep exercises={exercises} scores={scores} onPick={setExId} onCreated={(e) => { onExerciseCreated(e); setExId(e.id); }} />
        )}
      </DrawerContent>
    </Drawer>
  );
}

function PickStep({ exercises, scores, onPick, onCreated }: { exercises: Exercise[]; scores: Score[]; onPick: (id: string) => void; onCreated: (e: Exercise) => void }) {
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [muscle, setMuscle] = useState("full_body");
  const [kind, setKind] = useState<ScoreKind>("weight");
  const [pending, start] = useTransition();

  const last = useMemo(() => {
    const m = new Map<string, Score>();
    for (const s of scores) m.set(s.exercise_id, s);
    return m;
  }, [scores]);
  const recent = [...last.values()].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 6).map((s) => exercises.find((e) => e.id === s.exercise_id)).filter(Boolean) as Exercise[];
  const s = q.trim().toLowerCase();
  const list = exercises.filter((e) => !e.archived && (!s || e.name.toLowerCase().includes(s)));
  const exact = exercises.some((e) => e.name.toLowerCase() === s);

  function create() {
    const name = q.trim();
    if (!name) return;
    const measure = kind === "weight" ? "weight_reps" : kind === "time" ? "time" : kind === "distance" ? "distance" : "reps";
    start(async () => {
      const id = await saveExercise({ name, muscle, measure });
      if (!id) return void toast.error("Couldn't save. Try again.");
      onCreated({ id, name, muscle: muscle as Exercise["muscle"], measure, archived: false });
    });
  }

  const row = (e: Exercise) => {
    const l = last.get(e.id);
    return (
      <motion.button type="button" data-variant="ghost" whileTap={{ scale: 0.98 }} onClick={() => onPick(e.id)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-muted/60">
        <span className="flex size-10 flex-none items-center justify-center rounded-xl text-xs font-bold text-white" style={{ background: MUSCLE[e.muscle]?.color }}>{e.name.slice(0, 2).toUpperCase()}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{e.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{l ? `Last: ${fmtScore(l)} · ${fmtDate(l.day)}` : MUSCLE[e.muscle]?.label}</span>
        </span>
      </motion.button>
    );
  };

  return (
    <div>
      <DrawerTitle className="m-0 text-xl font-bold !text-foreground">Which movement?</DrawerTitle>
      <DrawerDescription className="mt-0.5 text-sm text-muted-foreground">Pick one, or type a new name.</DrawerDescription>
      <div className="relative mt-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input value={q} onChange={(e) => { setQ(e.target.value); setCreating(false); }} placeholder="Search, e.g. squat, Fran, run" className="w-full !pl-9" />
      </div>

      {q.trim() && !exact && (
        creating ? (
          <div className="mt-3 grid gap-3 rounded-2xl border p-3">
            <p className="font-semibold">New movement: {q.trim()}</p>
            <div>
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">How do you usually score it?</p>
              <div className="flex flex-wrap gap-1.5">
                {SCORE_KINDS.map((k) => (
                  <button key={k.id} type="button" data-variant="ghost" onClick={() => setKind(k.id)} className={cn("rounded-full border px-3 py-1.5 text-sm", kind === k.id && "border-foreground bg-foreground text-background")}>{k.emoji} {k.label}</button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">Body part</p>
              <div className="flex flex-wrap gap-1.5">
                {MUSCLES.map((m) => (
                  <button key={m.id} type="button" data-variant="ghost" onClick={() => setMuscle(m.id)} className="rounded-full border px-2.5 py-1 text-xs" style={muscle === m.id ? { background: m.color, borderColor: m.color, color: "#fff" } : undefined}>{m.label}</button>
                ))}
              </div>
            </div>
            <button type="button" data-variant="hero" disabled={pending} onClick={create} className="h-12 rounded-xl bg-[#12b76a] font-semibold text-white disabled:opacity-50">Create and continue</button>
          </div>
        ) : (
          <button type="button" data-variant="ghost" onClick={() => setCreating(true)} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed py-3 text-sm font-medium">
            <Plus className="size-4" /> Add &quot;{q.trim()}&quot; as a new movement
          </button>
        )
      )}

      {!s && recent.length > 0 && (
        <>
          <p className="mb-1 mt-4 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><History className="size-3.5" /> Recent</p>
          <ul className="grid gap-0.5">{recent.map((e) => <li key={e.id}>{row(e)}</li>)}</ul>
        </>
      )}
      <p className="mb-1 mt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{s ? "Matches" : "All movements"}</p>
      <ul className="grid gap-0.5">{list.map((e) => <li key={e.id}>{row(e)}</li>)}</ul>
      {s && list.length === 0 && <p className="py-3 text-sm text-muted-foreground">No match yet. Add it above.</p>}
    </div>
  );
}

const CHIP: Record<MetricKey, { label: string; emoji: string }> = {
  weight: { label: "Weight", emoji: "🏋️" }, reps: { label: "Reps", emoji: "🔁" }, time: { label: "Time", emoji: "⏱️" },
  distance: { label: "Distance", emoji: "📏" }, calories: { label: "Calories", emoji: "🔥" }, rounds: { label: "Rounds", emoji: "🔄" },
};

/** What a movement is usually scored with, before it has any logs. */
function startKeys(ex: Exercise): MetricKey[] {
  const k = defaultKind(ex);
  return k === "weight" ? ["weight", "reps"] : [k];
}

type Inputs = { weight: string; reps: string; min: string; sec: string; distance: string; calories: string; rounds: string; extra: string; sets: string };
const EMPTY: Inputs = { weight: "", reps: "", min: "", sec: "", distance: "", calories: "", rounds: "", extra: "", sets: "" };

function NumBox({ label, value, onChange, placeholder, decimal, autoFocus }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; decimal?: boolean; autoFocus?: boolean }) {
  return (
    <label className="grid min-w-0 gap-1 text-center text-xs font-medium text-muted-foreground">
      <input inputMode={decimal ? "decimal" : "numeric"} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoFocus={autoFocus} className="h-12 w-full rounded-xl text-center !text-xl font-bold tabular-nums" />
      <span>{label}</span>
    </label>
  );
}

function ScoreStep({ ex, day, scores, onBack, onSaved }: { ex: Exercise; day: string; scores: Score[]; onBack: () => void; onSaved: (s: Score) => void }) {
  const last = scores[scores.length - 1];
  const lastM = last ? metricsOf(last) : null;
  const [keys, setKeys] = useState<MetricKey[]>(() => (lastM && keysOf(lastM).length ? METRIC_CHIPS.filter((k) => lastM[k] != null) : startKeys(ex)));
  const [v, setV] = useState<Inputs>(EMPTY);
  const set = (k: keyof Inputs) => (x: string) => setV((o) => ({ ...o, [k]: x }));
  const [unit, setUnit] = useState<"m" | "km">(lastM?.distance != null && lastM.distance >= 1000 ? "km" : "m");
  const [note, setNote] = useState("");
  const [showMore, setShowMore] = useState(false);
  const [pending, start] = useTransition();

  // Best so far for each number, so a new best can be cheered
  const bests = useMemo(() => {
    const b = new Map<MetricKey, number>();
    for (const s of scores) {
      const m = metricsOf(s);
      for (const k of keysOf(m)) {
        const r = rankMetric(m, k, ex.name);
        if (!b.has(k) || r > b.get(k)!) b.set(k, r);
      }
    }
    return b;
  }, [scores, ex.name]);
  const mainKey = lastM ? keysOf(lastM)[0] : null;
  const series = mainKey ? scores.map((s) => ({ day: s.day, m: metricsOf(s) })).filter((x) => x.m[mainKey] != null).map((x) => ({ day: x.day, value: x.m[mainKey]! })) : [];
  const best = mainKey ? scores.reduce<Score | null>((b, s) => {
    const m = metricsOf(s);
    if (m[mainKey] == null) return b;
    return !b || rankMetric(m, mainKey, ex.name) > rankMetric(metricsOf(b), mainKey, ex.name) ? s : b;
  }, null) : null;

  function toggle(k: MetricKey) {
    setKeys((o) => (o.includes(k) ? o.filter((x) => x !== k) : METRIC_CHIPS.filter((x) => x === k || o.includes(x))));
  }
  function fill(s: Score) {
    const m = metricsOf(s);
    setKeys(METRIC_CHIPS.filter((k) => m[k] != null));
    const km = m.distance != null && m.distance >= 1000;
    setUnit(km ? "km" : "m");
    const str = (n: number | undefined) => (n == null ? "" : String(n));
    setV({
      weight: str(m.weight), reps: str(m.reps), calories: str(m.calories), rounds: str(m.rounds), extra: str(m.extra), sets: str(m.sets),
      min: m.time != null ? String(Math.floor(m.time / 60)) : "", sec: m.time != null ? String(Math.round(m.time % 60)) : "",
      distance: m.distance == null ? "" : String(km ? m.distance / 1000 : m.distance),
    });
    if (m.sets != null) setShowMore(true);
  }

  // The numbers typed so far, only for the chosen types
  const metrics: Metrics = {};
  if (keys.includes("weight") && toNum(v.weight) != null) metrics.weight = toNum(v.weight)!;
  if (keys.includes("reps") && toNum(v.reps) != null) metrics.reps = toNum(v.reps)!;
  if (keys.includes("time")) {
    const mi = toNum(v.min), se = toNum(v.sec);
    if (mi != null || se != null) metrics.time = (mi ?? 0) * 60 + (se ?? 0);
  }
  if (keys.includes("distance") && toNum(v.distance) != null) metrics.distance = toNum(v.distance)! * (unit === "km" ? 1000 : 1);
  if (keys.includes("calories") && toNum(v.calories) != null) metrics.calories = toNum(v.calories)!;
  if (keys.includes("rounds") && toNum(v.rounds) != null) {
    metrics.rounds = toNum(v.rounds)!;
    if (toNum(v.extra) != null) metrics.extra = toNum(v.extra)!;
  }
  if (toNum(v.sets) != null && (metrics.weight != null || metrics.reps != null)) metrics.sets = toNum(v.sets)!;
  const main = mainOf(metrics);
  const valid = !!main && Object.values(metrics).every((n) => n >= 0) && keysOf(metrics).some((k) => metrics[k]! > 0);

  function save() {
    if (!valid || !main) return;
    start(async () => {
      const res = await saveScore({ exercise_id: ex.id, day, metrics, note });
      if (!res) return void toast.error("Couldn't save. Check the numbers and try again.");
      const m = res.metrics as Metrics;
      const mm = mainOf(m)!;
      const row: Score = { id: res.id, created_at: res.created_at, exercise_id: ex.id, day, kind: mm.kind, value: mm.value, reps: mm.reps, sets: m.sets ?? null, note: note.trim() || null, metrics: m };
      const beat = scores.length > 0 ? keysOf(m).find((k) => bests.has(k) && rankMetric(m, k, ex.name) > bests.get(k)!) : undefined;
      const undo = { label: "Undo", onClick: () => void removeScore(res.id) };
      if (beat) {
        confetti({ particleCount: 120, spread: 75, origin: { y: 0.7 }, zIndex: 9999 });
        toast.success(`New best ${CHIP[beat].label.toLowerCase()} on ${ex.name}! ${fmtScore(row)}`, { action: undo });
      } else {
        toast.success(`${ex.name}: ${fmtScore(row)} saved`, { action: undo });
      }
      onSaved(row);
    });
  }

  const ph = (n: number | undefined, d = "0") => (n != null ? String(n) : d);
  const first = keys[0];

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex items-center gap-2">
        <button type="button" data-variant="ghost" onClick={onBack} aria-label="Pick another movement" className="flex size-9 flex-none items-center justify-center rounded-full bg-muted"><ChevronLeft className="size-5" /></button>
        <div className="min-w-0">
          <DrawerTitle className="m-0 truncate text-xl font-bold !text-foreground">{ex.name}</DrawerTitle>
          <DrawerDescription className="text-sm text-muted-foreground">What did you do?</DrawerDescription>
        </div>
      </div>

      {/* Last time */}
      {last ? (
        <div className="mt-3 rounded-2xl border bg-muted/30 p-3">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-muted-foreground">Last time · {fmtDate(last.day)}</p>
              <p className="text-lg font-bold leading-snug">{fmtScore(last)}</p>
              {best && best.id !== last.id && <p className="flex items-center gap-1 text-xs text-muted-foreground"><Trophy className="size-3 text-amber-500" /> Best {fmtScore(best)}</p>}
            </div>
            {series.length > 1 && <Sparkline kind={mainKey as ScoreKind} points={series} className="h-10 w-24" />}
          </div>
          <button type="button" data-variant="ghost" onClick={() => fill(last)} className="mt-2 h-9 w-full rounded-xl border bg-card text-sm font-medium">Same as last time</button>
        </div>
      ) : (
        <p className="mt-3 rounded-2xl border border-dashed p-3 text-sm text-muted-foreground">First score for {ex.name}. After you save it, you&apos;ll see it here next time.</p>
      )}

      {/* Which numbers */}
      <p className="mb-1.5 mt-4 text-xs font-medium text-muted-foreground">What did you track? Pick one or more</p>
      <div className="flex flex-wrap gap-1.5">
        {METRIC_CHIPS.map((k) => {
          const on = keys.includes(k);
          return (
            <button key={k} type="button" data-variant="ghost" aria-pressed={on} onClick={() => toggle(k)} className={cn("flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm", on && "border-[#12b76a] bg-[#12b76a] text-white")}>
              {on && <Check className="size-3.5" />}{CHIP[k].emoji} {CHIP[k].label}
            </button>
          );
        })}
      </div>

      {/* Numbers, one row per chosen type */}
      <div className="mt-3 grid gap-2">
        {keys.length === 0 && <p className="rounded-2xl border border-dashed p-3 text-center text-sm text-muted-foreground">Pick at least one above.</p>}
        {keys.map((k) => (
          <motion.div key={k} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2 rounded-2xl border bg-card p-2.5">
            <span className="text-sm font-semibold">{CHIP[k].emoji} {CHIP[k].label}</span>
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
              {k === "weight" && <div className="col-span-2"><NumBox label="kg" decimal value={v.weight} onChange={set("weight")} placeholder={ph(lastM?.weight)} autoFocus={first === k} /></div>}
              {k === "reps" && <div className="col-span-2"><NumBox label={keys.includes("weight") ? "reps per set" : "reps"} value={v.reps} onChange={set("reps")} placeholder={ph(lastM?.reps)} autoFocus={first === k} /></div>}
              {k === "time" && (<>
                <NumBox label="min" value={v.min} onChange={set("min")} placeholder={lastM?.time != null ? String(Math.floor(lastM.time / 60)) : "0"} autoFocus={first === k} />
                <NumBox label="sec" value={v.sec} onChange={set("sec")} placeholder={lastM?.time != null ? String(Math.round(lastM.time % 60)).padStart(2, "0") : "00"} />
              </>)}
              {k === "distance" && (<>
                <NumBox label={unit === "km" ? "km" : "metres"} decimal value={v.distance} onChange={set("distance")} placeholder="0" autoFocus={first === k} />
                <div className="grid grid-cols-2 gap-1 self-start rounded-xl bg-muted p-1">
                  {(["m", "km"] as const).map((u) => (
                    <button key={u} type="button" data-variant="ghost" onClick={() => setUnit(u)} className={cn("h-10 rounded-lg text-base font-semibold", unit === u && "bg-card shadow-sm")}>{u}</button>
                  ))}
                </div>
              </>)}
              {k === "calories" && <div className="col-span-2"><NumBox label="cal" value={v.calories} onChange={set("calories")} placeholder={ph(lastM?.calories)} autoFocus={first === k} /></div>}
              {k === "rounds" && (<>
                <NumBox label="rounds" value={v.rounds} onChange={set("rounds")} placeholder={ph(lastM?.rounds)} autoFocus={first === k} />
                <NumBox label="+ extra reps" value={v.extra} onChange={set("extra")} placeholder="0" />
              </>)}
            </div>
          </motion.div>
        ))}
      </div>

      {/* Folded extras */}
      {showMore ? (
        <div className="mt-3 grid gap-2">
          {(keys.includes("weight") || keys.includes("reps")) && (
            <label className="flex items-center justify-between gap-3 text-sm">Sets<input inputMode="numeric" value={v.sets} onChange={(e) => set("sets")(e.target.value)} placeholder="1" className="h-10 w-24 text-center" /></label>
          )}
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note, e.g. felt easy, belt on, scaled" maxLength={300} className="w-full" />
        </div>
      ) : (
        <button type="button" data-variant="ghost" onClick={() => setShowMore(true)} className="mt-3 self-start text-sm font-medium text-muted-foreground underline underline-offset-4">
          Add {keys.includes("weight") || keys.includes("reps") ? "sets or a note" : "a note"}
        </button>
      )}

      <div className="sheet-footer -mx-5 mt-auto bg-card px-5 pt-4">
        <button type="button" data-variant="hero" disabled={!valid || pending} onClick={save} className="h-14 w-full truncate rounded-2xl bg-[#12b76a] px-3 text-lg font-semibold text-white shadow-lg disabled:opacity-40">
          {pending ? "Saving…" : valid && main ? `Save ${fmtScore({ ...main, sets: metrics.sets ?? null, metrics })}` : "Type your score"}
        </button>
      </div>
    </div>
  );
}
