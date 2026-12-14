"use client";

import { useRef, useState, useTransition } from "react";
import { motion } from "motion/react";
import { toast } from "sonner";
import { ClipboardPaste, FileUp, Pencil } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { replacePlan, savePlanDay } from "@/app/workouts/actions";
import { KIND, type Exercise } from "@/lib/gym";
import { movementsIn, parseWeek, planKind, WEEKDAYS, type PlanDay } from "@/lib/gym-scores";
import { cn } from "@/lib/utils";

const DAY_KINDS = [
  { id: "gym", label: "Gym", emoji: "🏋️", color: "#12b76a" },
  { id: "crossfit", label: "CrossFit", emoji: "🔥", color: "#f04438" },
  { id: "other", label: "Other", emoji: "🏃", color: "#0ba5ec" },
  { id: "rest", label: "Rest", emoji: "😴", color: "#98a2b3" },
];

const EXAMPLE = `Monday: Back squat 5x5, Bench press 4x8, Plank 3x1 min
Tuesday: CrossFit WOD
Wednesday: Rest
Thursday: Deadlift 5x3, Pull-up 4x max, Lateral raise 3x12
Friday: Run 5 km
Saturday: Fran
Sunday: Rest`;

export function PlanWeek({ plan, exercises, todayWeekday, onPlanChange }: {
  plan: PlanDay[]; exercises: Exercise[]; todayWeekday: number; onPlanChange: (p: PlanDay[]) => void;
}) {
  const [editing, setEditing] = useState<number | null>(null);
  const [importing, setImporting] = useState(false);

  return (
    <div>
      <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <p className="text-sm text-muted-foreground">Your week. Tap a day to type or change it.</p>
        <button type="button" data-variant="ghost" onClick={() => setImporting(true)} className="flex h-9 items-center gap-1.5 rounded-full border bg-card px-3 text-sm font-medium">
          <ClipboardPaste className="size-4" /> Paste week
        </button>
      </div>

      <ul className="grid gap-2">
        {WEEKDAYS.map((name, i) => {
          const wd = i + 1;
          const p = plan.find((x) => x.weekday === wd);
          const k = p ? KIND[p.kind] ?? KIND.gym : null;
          const moves = movementsIn(p?.notes ?? null, exercises);
          return (
            <li key={wd}>
              <motion.button type="button" data-variant="ghost" whileTap={{ scale: 0.99 }} onClick={() => setEditing(wd)}
                className={cn("grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 rounded-2xl border bg-card p-3 text-left", wd === todayWeekday && "ring-2 ring-[#12b76a]")}>
                <span className="flex size-11 flex-none flex-col items-center justify-center rounded-xl text-white" style={{ background: k?.color ?? "#d0d5dd" }}>
                  <span className="text-[10px] font-semibold uppercase leading-none">{name.slice(0, 3)}</span>
                  <span className="text-base leading-tight">{k?.emoji ?? "😴"}</span>
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{name}{wd === todayWeekday && <span className="ml-1.5 rounded-full bg-[#12b76a]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#0e9f5d]">TODAY</span>}</span>
                  <span className={cn("mt-0.5 line-clamp-2 whitespace-pre-line text-sm", p ? "text-foreground/80" : "text-muted-foreground")}>{p?.notes || "Rest day"}</span>
                  {moves.length > 0 && <span className="mt-1 block truncate text-xs text-muted-foreground">{moves.length} movement{moves.length === 1 ? "" : "s"} ready to log</span>}
                </span>
                <Pencil className="mt-1 size-4 text-muted-foreground" />
              </motion.button>
            </li>
          );
        })}
      </ul>

      <DayEditor weekday={editing} plan={plan} exercises={exercises} onClose={() => setEditing(null)} onSaved={(wd, kind, notes) => {
        const rest = plan.filter((x) => x.weekday !== wd);
        onPlanChange(kind === "rest" || !notes.trim() ? rest : [...rest, { id: `tmp-${wd}`, weekday: wd, kind, notes }].sort((a, b) => a.weekday - b.weekday));
      }} />
      <ImportSheet open={importing} hasPlan={plan.length > 0} exercises={exercises} onClose={() => setImporting(false)} onSaved={(days) => onPlanChange(days.map((d) => ({ id: `tmp-${d.weekday}`, ...d })))} />
    </div>
  );
}

function DayEditor({ weekday, plan, exercises, onClose, onSaved }: {
  weekday: number | null; plan: PlanDay[]; exercises: Exercise[]; onClose: () => void; onSaved: (wd: number, kind: string, notes: string) => void;
}) {
  return (
    <Drawer open={weekday != null} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DrawerContent>
        {weekday != null && <DayForm key={weekday} weekday={weekday} current={plan.find((x) => x.weekday === weekday)} exercises={exercises} onDone={(k, n) => { onSaved(weekday, k, n); onClose(); }} />}
      </DrawerContent>
    </Drawer>
  );
}

function DayForm({ weekday, current, exercises, onDone }: { weekday: number; current?: PlanDay; exercises: Exercise[]; onDone: (kind: string, notes: string) => void }) {
  const [kind, setKind] = useState(current?.kind ?? "gym");
  const [notes, setNotes] = useState(current?.notes ?? "");
  const [pending, start] = useTransition();
  const moves = movementsIn(notes, exercises);

  function save() {
    start(async () => {
      await savePlanDay({ weekday, kind, notes });
      toast.success(kind === "rest" || !notes.trim() ? `${WEEKDAYS[weekday - 1]} is a rest day` : `${WEEKDAYS[weekday - 1]} saved`);
      onDone(kind, notes);
    });
  }

  return (
    <div>
      <DrawerTitle className="m-0 text-xl font-bold !text-foreground">{WEEKDAYS[weekday - 1]}</DrawerTitle>
      <DrawerDescription className="text-sm text-muted-foreground">What&apos;s the plan for this day?</DrawerDescription>
      <div className="mt-3 grid grid-cols-4 gap-1.5">
        {DAY_KINDS.map((k) => (
          <button key={k.id} type="button" data-variant="ghost" onClick={() => setKind(k.id)} className="flex flex-col items-center gap-0.5 rounded-2xl border py-2 text-xs font-medium" style={kind === k.id ? { background: k.color, borderColor: k.color, color: "#fff" } : undefined}>
            <span className="text-lg">{k.emoji}</span>{k.label}
          </button>
        ))}
      </div>
      {kind !== "rest" && (
        <>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={6} maxLength={2000} placeholder={"Type it the way you like, e.g.\nBack squat 5x5 @ 80 kg\nBench press 4x8\nWOD: 12 min AMRAP of 10 wall balls, 10 burpees"} className="mt-3 w-full resize-none rounded-2xl" />
          {moves.length > 0 && (
            <div className="mt-2">
              <p className="mb-1 text-xs text-muted-foreground">You&apos;ll be able to log these with one tap:</p>
              <div className="flex flex-wrap gap-1.5">{moves.map((m) => <span key={m.id} className="rounded-full bg-[#12b76a]/12 px-2.5 py-1 text-xs font-medium text-[#0e9f5d]">{m.name}</span>)}</div>
            </div>
          )}
        </>
      )}
      <button type="button" data-variant="hero" disabled={pending || (kind !== "rest" && !notes.trim() && !current)} onClick={save} className="mt-4 h-13 w-full rounded-2xl bg-[#12b76a] py-3.5 text-lg font-semibold text-white disabled:opacity-40">
        {pending ? "Saving…" : kind === "rest" ? "Make it a rest day" : "Save"}
      </button>
    </div>
  );
}

function ImportSheet({ open, hasPlan, exercises, onClose, onSaved }: {
  open: boolean; hasPlan: boolean; exercises: Exercise[]; onClose: () => void; onSaved: (days: { weekday: number; kind: string; notes: string }[]) => void;
}) {
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const file = useRef<HTMLInputElement>(null);
  const days = parseWeek(text).map((d) => ({ ...d, kind: planKind(d.notes) }));
  const training = days.filter((d) => d.kind !== "rest");

  async function readFile(f: File | undefined) {
    if (!f) return;
    if (f.size > 200_000) return void toast.error("That file is too big. Paste the text instead.");
    if (!/^text\/|json|csv|markdown/.test(f.type) && !/\.(txt|md|csv|text)$/i.test(f.name)) {
      return void toast.error("I can read text files (.txt, .md, .csv). For Word or PDF, copy the text and paste it here.");
    }
    setText(await f.text());
  }

  function save() {
    start(async () => {
      await replacePlan(days);
      toast.success(`Plan saved: ${training.length} training day${training.length === 1 ? "" : "s"}`);
      onSaved(training);
      setText("");
      onClose();
    });
  }

  return (
    <Drawer open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DrawerContent className="h-[90dvh]">
        <DrawerTitle className="m-0 text-xl font-bold !text-foreground">Paste your week</DrawerTitle>
        <DrawerDescription className="text-sm text-muted-foreground">Start each day with its name, like &quot;Monday:&quot;. Copy it from Notes, WhatsApp or your coach.</DrawerDescription>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} placeholder={EXAMPLE} className="mt-3 w-full resize-none rounded-2xl font-mono !text-[16px]" />
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" data-variant="ghost" onClick={() => file.current?.click()} className="flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-medium"><FileUp className="size-4" /> Upload a text file</button>
          {!text && <button type="button" data-variant="ghost" onClick={() => setText(EXAMPLE)} className="h-9 rounded-full border px-3 text-sm font-medium">Try the example</button>}
          <input ref={file} type="file" accept=".txt,.md,.csv,text/plain,text/markdown,text/csv" className="hidden" onChange={(e) => { void readFile(e.target.files?.[0]); e.target.value = ""; }} />
        </div>

        {text.trim() && (
          days.length === 0 ? (
            <p className="mt-3 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">I can&apos;t find any day names yet. Start lines with Monday, Tue, Wed…</p>
          ) : (
            <div className="mt-4">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Check it</p>
              <ul className="grid gap-1.5">
                {WEEKDAYS.map((name, i) => {
                  const d = days.find((x) => x.weekday === i + 1);
                  const k = DAY_KINDS.find((x) => x.id === (d?.kind ?? "rest"))!;
                  const n = movementsIn(d?.notes ?? null, exercises).length;
                  return (
                    <li key={name} className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 rounded-xl border p-2 text-sm">
                      <span className="w-20 font-semibold">{k.emoji} {name.slice(0, 3)}</span>
                      <span className="min-w-0">
                        <span className="line-clamp-2 whitespace-pre-line text-foreground/80">{d?.kind === "rest" || !d ? "Rest" : d.notes}</span>
                        {n > 0 && <span className="text-xs text-muted-foreground">{n} movement{n === 1 ? "" : "s"} found</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )
        )}

        <div className="sheet-footer -mx-5 mt-4 bg-card px-5 pt-2">
          <button type="button" data-variant="hero" disabled={!training.length || pending} onClick={save} className="h-14 w-full rounded-2xl bg-[#12b76a] text-lg font-semibold text-white disabled:opacity-40">
            {pending ? "Saving…" : hasPlan ? "Replace my plan with this" : "Use this plan"}
          </button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
