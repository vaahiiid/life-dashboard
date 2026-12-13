"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { toast, Toaster } from "sonner";
import { ArrowDown, ArrowLeft, ArrowUp, Minus, Plus, Trash2, X } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { removePlanSession, savePlanSession } from "@/app/workouts/actions";
import { KIND, KINDS, MUSCLE, type Exercise, type TemplateItem } from "@/lib/gym";
import { cn } from "@/lib/utils";
import { ExercisePicker } from "./exercise-picker";

export type PlanItem = { id: string; weekday: number; kind: string; notes: string | null; duration_min: number | null; template: TemplateItem[] };
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function PlanEditor({ initial, exercises: allEx }: { initial: PlanItem[]; exercises: Exercise[] }) {
  const [plan, setPlan] = useState(initial);
  const [exercises, setExercises] = useState(allEx);
  const [edit, setEdit] = useState<PlanItem | null>(null);
  const exById = new Map(exercises.map((e) => [e.id, e]));

  return (
    <div>
      <Toaster position="bottom-center" richColors offset={90} />
      <div className="mb-4 flex items-center gap-2">
        <Link href="/workouts" className="flex size-10 items-center justify-center rounded-full border" aria-label="Back to Gym"><ArrowLeft className="size-5" /></Link>
        <div>
          <h1 className="m-0 text-2xl font-bold">My weekly plan</h1>
          <p className="text-sm text-muted-foreground">Your usual week. On the Gym page, &quot;Fill week from plan&quot; adds these with their exercises.</p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {WEEKDAYS.map((name, i) => {
          const wd = i + 1;
          const items = plan.filter((p) => p.weekday === wd);
          return (
            <section key={name} className="rounded-2xl border bg-card p-3 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="m-0 text-base font-bold">{name}</h2>
                <button type="button" data-variant="ghost" onClick={() => setEdit({ id: "", weekday: wd, kind: "gym", notes: "", duration_min: 60, template: [] })} className="flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-semibold text-[#12a26b] hover:bg-[#12b76a]/10"><Plus className="size-4" /> Add</button>
              </div>
              {items.length === 0 && <p className="mt-1 text-sm text-muted-foreground">Rest</p>}
              <div className="mt-2 grid gap-2">
                {items.map((p) => {
                  const k = KIND[p.kind] ?? KIND.gym;
                  return (
                    <motion.button layout key={p.id} type="button" data-variant="ghost" onClick={() => setEdit(p)} className="rounded-xl border p-3 text-left" style={{ borderLeft: `4px solid ${k.color}` }}>
                      <p className="font-semibold">{k.emoji} {p.notes || k.label}{p.duration_min ? <span className="font-normal text-muted-foreground"> · {p.duration_min} min</span> : null}</p>
                      {p.template.length > 0 && (
                        <p className="mt-1 text-xs text-muted-foreground" style={{ whiteSpace: "normal" }}>
                          {p.template.map((t) => `${exById.get(t.exercise_id)?.name ?? "?"} ${t.sets}×${t.reps ?? "–"}${t.weight_kg ? ` @ ${t.weight_kg} kg` : ""}`).join(" · ")}
                        </p>
                      )}
                    </motion.button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
      {edit && <PlanSheet
        key={edit.id || `new-${edit.weekday}`}
        item={edit}
        exercises={exercises}
        onCreated={(e) => setExercises((l) => [...l, e])}
        onClose={() => setEdit(null)}
        onSaved={(p) => setPlan((l) => (l.some((x) => x.id === p.id) ? l.map((x) => (x.id === p.id ? p : x)) : [...l, p]))}
        onDeleted={(id) => setPlan((l) => l.filter((x) => x.id !== id))}
      />}
    </div>
  );
}

function PlanSheet({ item, exercises, onClose, onSaved, onDeleted, onCreated }: { item: PlanItem; exercises: Exercise[]; onClose: () => void; onSaved: (p: PlanItem) => void; onDeleted: (id: string) => void; onCreated: (e: Exercise) => void }) {
  const [p, setP] = useState<PlanItem>(item);
  const [picker, setPicker] = useState(false);
  const [pending, start] = useTransition();
  const exById = new Map(exercises.map((e) => [e.id, e]));
  const set = (c: Partial<PlanItem>) => setP({ ...p, ...c });
  const setT = (i: number, c: Partial<TemplateItem>) => set({ template: p.template.map((t, k) => (k === i ? { ...t, ...c } : t)) });
  const move = (i: number, d: number) => {
    const t = [...p.template];
    const j = i + d;
    if (j < 0 || j >= t.length) return;
    [t[i], t[j]] = [t[j], t[i]];
    set({ template: t });
  };

  function save() {
    start(async () => {
      const id = await savePlanSession({ ...p, id: p.id || undefined });
      if (id) {
        onSaved({ ...p, id });
        toast.success("Plan saved");
        onClose();
      } else toast.error("Couldn't save. Try again.");
    });
  }

  return (
    <Drawer open onOpenChange={(o) => !o && onClose()}>
      <DrawerContent className="h-[92dvh]">
        <DrawerTitle className="m-0 text-xl font-bold !text-foreground">{p.id ? "Edit session" : "New session"}</DrawerTitle>
        <DrawerDescription className="sr-only">Set the day, type and exercises for this planned session.</DrawerDescription>

        <div className="no-scrollbar -mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1">
          {WEEKDAYS.map((d, i) => (
            <button key={d} type="button" data-variant="ghost" onClick={() => set({ weekday: i + 1 })} className={cn("flex-none rounded-full border px-3 py-1.5 text-sm", p.weekday === i + 1 && "border-[#465fff] bg-[#465fff] font-semibold text-white")}>{d.slice(0, 3)}</button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {KINDS.map((k) => (
            <button key={k.id} type="button" data-variant="ghost" onClick={() => set({ kind: k.id })} className="rounded-xl border py-2 text-sm font-medium" style={p.kind === k.id ? { background: k.color, borderColor: k.color, color: "#fff" } : undefined}>{k.emoji} {k.label}</button>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <input value={p.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} placeholder="Name, e.g. Push day" className="min-w-0 flex-1" />
          <label className="flex items-center gap-1 text-sm text-muted-foreground">
            <input value={p.duration_min ?? ""} onChange={(e) => set({ duration_min: e.target.value ? Number(e.target.value.replace(/\D/g, "")) || null : null })} inputMode="numeric" className="!w-16 text-center" /> min
          </label>
        </div>

        <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Exercises</p>
        <div className="mt-2 grid gap-2">
          {p.template.map((t, i) => {
            const e = exById.get(t.exercise_id);
            return (
              <div key={`${t.exercise_id}-${i}`} className="rounded-xl border p-3" style={{ borderLeft: `4px solid ${MUSCLE[e?.muscle ?? ""]?.color ?? "#98a2b3"}` }}>
                <div className="flex items-center gap-1">
                  <p className="min-w-0 flex-1 truncate font-semibold">{e?.name ?? "Exercise"}</p>
                  <button type="button" data-variant="ghost" onClick={() => move(i, -1)} aria-label="Move up" className="rounded-lg p-1.5 hover:bg-muted"><ArrowUp className="size-4" /></button>
                  <button type="button" data-variant="ghost" onClick={() => move(i, 1)} aria-label="Move down" className="rounded-lg p-1.5 hover:bg-muted"><ArrowDown className="size-4" /></button>
                  <button type="button" data-variant="ghost" onClick={() => set({ template: p.template.filter((_, k) => k !== i) })} aria-label="Remove" className="rounded-lg p-1.5 text-[#f04438] hover:bg-[#f04438]/10"><X className="size-4" /></button>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  <Stepper label="Sets" value={t.sets} onChange={(v) => setT(i, { sets: Math.max(1, Math.min(20, v ?? 1)) })} />
                  <Stepper label="Reps" value={t.reps} onChange={(v) => setT(i, { reps: v })} />
                  <Stepper label="kg" value={t.weight_kg} step={2.5} onChange={(v) => setT(i, { weight_kg: v })} />
                </div>
              </div>
            );
          })}
        </div>
        <button type="button" data-variant="ghost" onClick={() => setPicker(true)} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed py-3 text-sm font-semibold text-[#12a26b]"><Plus className="size-4" /> Add exercises</button>
        <p className="mt-1 text-xs text-muted-foreground">Leave kg empty to use what you lifted last time.</p>

        <div className="sticky bottom-0 -mx-5 mt-4 flex gap-2 bg-card px-5 pt-2">
          {p.id && (
            <button type="button" data-variant="ghost" onClick={() => { const id = p.id; onDeleted(id); onClose(); start(() => removePlanSession(id)); toast("Removed from your plan"); }} className="flex h-12 items-center gap-1 rounded-xl px-4 text-[#f04438]"><Trash2 className="size-4" /> Delete</button>
          )}
          <button type="button" data-variant="hero" disabled={pending} onClick={save} className="h-12 flex-1 rounded-xl bg-[#12b76a] font-semibold text-white">Save</button>
        </div>
        <ExercisePicker open={picker} multi exercises={exercises} onCreated={onCreated} onClose={() => setPicker(false)} onPick={(ids) => { setPicker(false); set({ template: [...p.template, ...ids.map((id) => ({ exercise_id: id, sets: 3, reps: 10, weight_kg: null }))] }); }} />
      </DrawerContent>
    </Drawer>
  );
}

function Stepper({ label, value, onChange, step = 1 }: { label: string; value: number | null; onChange: (v: number | null) => void; step?: number }) {
  const [text, setText] = useState(value == null ? "" : String(value));
  const bump = (d: number) => {
    const v = Math.max(0, Math.round(((Number(text.replace(",", ".")) || 0) + d) * 100) / 100) || null;
    setText(v == null ? "" : String(v));
    onChange(v);
  };
  return (
    <div>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <div className="mt-0.5 flex items-center rounded-xl border">
        <button type="button" data-variant="ghost" onClick={() => bump(-step)} className="p-2" aria-label={`Less ${label}`}><Minus className="size-3.5" /></button>
        <input value={text} onChange={(e) => setText(e.target.value.replace(/[^0-9.,]/g, ""))} onBlur={() => onChange(text ? Number(text.replace(",", ".")) || null : null)} inputMode="decimal" placeholder="–" className="!h-8 min-w-0 flex-1 !border-0 !px-0 text-center font-semibold !shadow-none !ring-0" />
        <button type="button" data-variant="ghost" onClick={() => bump(step)} className="p-2" aria-label={`More ${label}`}><Plus className="size-3.5" /></button>
      </div>
    </div>
  );
}
