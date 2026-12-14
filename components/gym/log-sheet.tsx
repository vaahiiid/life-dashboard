"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { motion } from "motion/react";
import confetti from "canvas-confetti";
import { toast } from "sonner";
import { ChevronLeft, History, Plus, Search, Trophy } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { removeScore, saveExercise, saveScore } from "@/app/workouts/actions";
import { MUSCLE, MUSCLES, type Exercise } from "@/lib/gym";
import { defaultKind, fmtScore, rank, SCORE_KIND, SCORE_KINDS, type Score, type ScoreKind } from "@/lib/gym-scores";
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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid min-w-0 gap-1 text-center text-xs font-medium text-muted-foreground">{children}<span>{label}</span></label>;
}

function ScoreStep({ ex, day, scores, onBack, onSaved }: { ex: Exercise; day: string; scores: Score[]; onBack: () => void; onSaved: (s: Score) => void }) {
  const lastAny = scores[scores.length - 1];
  const [kind, setKind] = useState<ScoreKind>(lastAny?.kind ?? defaultKind(ex));
  const ofKind = scores.filter((s) => s.kind === kind);
  const last = ofKind[ofKind.length - 1];
  const best = ofKind.reduce<Score | null>((b, s) => (!b || rank(s, ex.name) > rank(b, ex.name) ? s : b), null);

  const [a, setA] = useState(""); // kg, reps, minutes, distance, calories, rounds
  const [b, setB] = useState(""); // reps (weight), seconds (time), extra reps (rounds)
  const [sets, setSets] = useState("");
  const [unit, setUnit] = useState<"m" | "km">("m");
  const [note, setNote] = useState("");
  const [showMore, setShowMore] = useState(false);
  const [pending, start] = useTransition();

  function fill(s: Score) {
    setKind(s.kind);
    if (s.kind === "time") { setA(String(Math.floor(s.value / 60))); setB(String(Math.round(s.value % 60))); }
    else if (s.kind === "distance" && s.value >= 1000) { setUnit("km"); setA(String(s.value / 1000)); }
    else { setA(String(s.value)); setB(s.reps != null ? String(s.reps) : ""); }
    setSets(s.sets ? String(s.sets) : "");
  }
  function switchKind(k: ScoreKind) {
    setKind(k); setA(""); setB(""); setSets(""); setUnit("m");
  }

  const value = (() => {
    const x = toNum(a), y = toNum(b);
    if (kind === "time") return x == null && y == null ? null : (x ?? 0) * 60 + (y ?? 0);
    if (kind === "distance") return x == null ? null : unit === "km" ? x * 1000 : x;
    return x;
  })();
  const valid = value != null && value >= 0 && (kind === "time" ? value > 0 : true);

  function save() {
    if (!valid) return;
    const reps = kind === "weight" || kind === "rounds" ? toNum(b) : null;
    const s = toNum(sets);
    start(async () => {
      const res = await saveScore({ exercise_id: ex.id, day, kind, value: value!, reps, sets: s, note });
      if (!res) return void toast.error("Couldn't save. Check the numbers and try again.");
      const row: Score = { id: res.id, created_at: res.created_at, exercise_id: ex.id, day, kind, value: Math.round(value! * 100) / 100, reps: reps != null ? Math.round(reps) : null, sets: s != null ? Math.round(s) : null, note: note.trim() || null };
      const isBest = ofKind.length > 0 && (!best || rank(row, ex.name) > rank(best, ex.name));
      if (isBest) {
        confetti({ particleCount: 120, spread: 75, origin: { y: 0.7 }, zIndex: 9999 });
        toast.success(`New best on ${ex.name}! ${fmtScore(row)}`, { action: { label: "Undo", onClick: () => void removeScore(res.id) } });
      } else {
        toast.success(`${ex.name}: ${fmtScore(row)} saved`, { action: { label: "Undo", onClick: () => void removeScore(res.id) } });
      }
      onSaved(row);
    });
  }

  const big = "h-14 w-full rounded-2xl text-center !text-2xl font-bold tabular-nums";

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex items-center gap-2">
        {(
          <button type="button" data-variant="ghost" onClick={onBack} aria-label="Pick another movement" className="flex size-9 flex-none items-center justify-center rounded-full bg-muted"><ChevronLeft className="size-5" /></button>
        )}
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
              <p className="truncate text-lg font-bold">{fmtScore(last)}</p>
              {best && best.id !== last.id && <p className="flex items-center gap-1 text-xs text-muted-foreground"><Trophy className="size-3 text-amber-500" /> Best {fmtScore(best)}</p>}
            </div>
            {ofKind.length > 1 && <Sparkline kind={kind} points={ofKind.map((s) => ({ day: s.day, value: s.value }))} className="h-10 w-24" />}
          </div>
          <button type="button" data-variant="ghost" onClick={() => fill(last)} className="mt-2 h-9 w-full rounded-xl border bg-card text-sm font-medium">Same as last time</button>
        </div>
      ) : (
        <p className="mt-3 rounded-2xl border border-dashed p-3 text-sm text-muted-foreground">No {SCORE_KIND[kind].label.toLowerCase()} scores for {ex.name} yet. After you save one, you&apos;ll see it here next time.</p>
      )}

      {/* Kind of score */}
      <p className="mb-1.5 mt-4 text-xs font-medium text-muted-foreground">Score type</p>
      <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {SCORE_KINDS.map((k) => (
          <button key={k.id} type="button" data-variant="ghost" onClick={() => switchKind(k.id)} className={cn("flex-none rounded-full border px-3 py-1.5 text-sm", kind === k.id && "border-[#12b76a] bg-[#12b76a] text-white")}>{k.emoji} {k.label}</button>
        ))}
      </div>

      {/* Numbers */}
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
        {kind === "weight" && (<>
          <Field label="kg"><input inputMode="decimal" value={a} onChange={(e) => setA(e.target.value)} placeholder={last ? String(last.value) : "0"} className={big} autoFocus /></Field>
          <Field label="reps"><input inputMode="numeric" value={b} onChange={(e) => setB(e.target.value)} placeholder={last?.reps != null ? String(last.reps) : "5"} className={big} /></Field>
        </>)}
        {kind === "reps" && <div className="col-span-2"><Field label="reps"><input inputMode="numeric" value={a} onChange={(e) => setA(e.target.value)} placeholder={last ? String(last.value) : "0"} className={big} autoFocus /></Field></div>}
        {kind === "time" && (<>
          <Field label="minutes"><input inputMode="numeric" value={a} onChange={(e) => setA(e.target.value)} placeholder="0" className={big} autoFocus /></Field>
          <Field label="seconds"><input inputMode="numeric" value={b} onChange={(e) => setB(e.target.value)} placeholder="00" className={big} /></Field>
        </>)}
        {kind === "distance" && (<>
          <Field label={unit === "km" ? "kilometres" : "metres"}><input inputMode="decimal" value={a} onChange={(e) => setA(e.target.value)} placeholder="0" className={big} autoFocus /></Field>
          <div className="grid grid-cols-2 gap-1 self-start rounded-2xl bg-muted p-1">
            {(["m", "km"] as const).map((u) => (
              <button key={u} type="button" data-variant="ghost" onClick={() => setUnit(u)} className={cn("h-12 rounded-xl text-lg font-semibold", unit === u && "bg-card shadow-sm")}>{u}</button>
            ))}
          </div>
        </>)}
        {kind === "calories" && <div className="col-span-2"><Field label="calories"><input inputMode="numeric" value={a} onChange={(e) => setA(e.target.value)} placeholder="0" className={big} autoFocus /></Field></div>}
        {kind === "rounds" && (<>
          <Field label="rounds"><input inputMode="numeric" value={a} onChange={(e) => setA(e.target.value)} placeholder="0" className={big} autoFocus /></Field>
          <Field label="+ extra reps"><input inputMode="numeric" value={b} onChange={(e) => setB(e.target.value)} placeholder="0" className={big} /></Field>
        </>)}
      </div>

      {/* Folded extras */}
      {showMore ? (
        <div className="mt-3 grid gap-2">
          {(kind === "weight" || kind === "reps") && (
            <label className="flex items-center justify-between gap-3 text-sm">Sets<input inputMode="numeric" value={sets} onChange={(e) => setSets(e.target.value)} placeholder="1" className="h-10 w-24 text-center" /></label>
          )}
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note, e.g. felt easy, belt on, scaled" maxLength={300} className="w-full" />
        </div>
      ) : (
        <button type="button" data-variant="ghost" onClick={() => setShowMore(true)} className="mt-3 self-start text-sm font-medium text-muted-foreground underline underline-offset-4">
          Add {kind === "weight" || kind === "reps" ? "sets or a note" : "a note"}
        </button>
      )}

      <div className="sheet-footer -mx-5 mt-auto bg-card px-5 pt-4">
        <button type="button" data-variant="hero" disabled={!valid || pending} onClick={save} className="h-14 w-full rounded-2xl bg-[#12b76a] text-lg font-semibold text-white shadow-lg disabled:opacity-40">
          {pending ? "Saving…" : valid ? `Save ${fmtScore({ kind, value: value!, reps: kind === "weight" || kind === "rounds" ? toNum(b) : null, sets: toNum(sets) })}` : "Type your score"}
        </button>
      </div>
    </div>
  );
}
