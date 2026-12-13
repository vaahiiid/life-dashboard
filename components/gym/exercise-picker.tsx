"use client";

import { useMemo, useState, useTransition } from "react";
import { motion } from "motion/react";
import { Check, Plus, Search } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { saveExercise } from "@/app/workouts/actions";
import { MEASURES, MUSCLE, MUSCLES, type Exercise } from "@/lib/gym";
import { cn } from "@/lib/utils";

/** Bottom sheet to pick one or more exercises, search, filter by muscle, or create a new one. */
export function ExercisePicker({ open, exercises, onClose, onPick, multi = false, onCreated }: {
  open: boolean; exercises: Exercise[]; onClose: () => void; onPick: (ids: string[]) => void; multi?: boolean; onCreated?: (e: Exercise) => void;
}) {
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<string>("all");
  const [picked, setPicked] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [newMuscle, setNewMuscle] = useState("full_body");
  const [newMeasure, setNewMeasure] = useState("weight_reps");
  const [pending, start] = useTransition();

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return exercises.filter((e) => !e.archived && (muscle === "all" || e.muscle === muscle) && (!s || e.name.toLowerCase().includes(s)));
  }, [exercises, q, muscle]);

  function choose(id: string) {
    if (!multi) {
      onPick([id]);
      reset();
      return;
    }
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  }
  function reset() {
    setQ("");
    setPicked([]);
    setCreating(false);
  }
  function create() {
    const name = q.trim();
    if (!name) return;
    start(async () => {
      const id = await saveExercise({ name, muscle: newMuscle, measure: newMeasure });
      if (!id) return;
      const e: Exercise = { id, name, muscle: newMuscle as Exercise["muscle"], measure: newMeasure as Exercise["measure"], archived: false };
      onCreated?.(e);
      choose(id);
      setCreating(false);
    });
  }

  return (
    <Drawer open={open} onOpenChange={(o) => { if (!o) { onClose(); reset(); } }}>
      <DrawerContent className="h-[88dvh]">
        <DrawerTitle className="m-0 text-xl font-bold !text-foreground">Add exercise{multi ? "s" : ""}</DrawerTitle>
        <DrawerDescription className="sr-only">Search your exercises or make a new one.</DrawerDescription>
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search, e.g. squat" className="w-full !pl-9" />
        </div>
        <div className="no-scrollbar -mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {[{ id: "all", label: "All", color: "#101828" }, ...MUSCLES].map((m) => (
            <button key={m.id} type="button" data-variant="ghost" onClick={() => setMuscle(m.id)} className="flex-none rounded-full border px-3 py-1 text-xs font-medium" style={muscle === m.id ? { background: m.color, borderColor: m.color, color: "#fff" } : undefined}>{m.label}</button>
          ))}
        </div>

        <ul className="mt-2 grid gap-1">
          {list.map((e) => {
            const on = picked.includes(e.id);
            return (
              <li key={e.id}>
                <motion.button type="button" data-variant="ghost" whileTap={{ scale: 0.98 }} onClick={() => choose(e.id)} className={cn("flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-muted/60", on && "bg-[#12b76a]/10")}>
                  <span className="flex size-9 flex-none items-center justify-center rounded-lg text-xs font-bold text-white" style={{ background: MUSCLE[e.muscle]?.color }}>{e.name.slice(0, 2).toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{e.name}</span>
                    <span className="block text-xs text-muted-foreground">{MUSCLE[e.muscle]?.label} · {MEASURES.find((m) => m.id === e.measure)?.label}</span>
                  </span>
                  {multi && <span className={cn("flex size-6 items-center justify-center rounded-full border-2", on && "border-[#12b76a] bg-[#12b76a] text-white")}>{on && <Check className="size-3.5" />}</span>}
                </motion.button>
              </li>
            );
          })}
        </ul>

        {q.trim() && !list.some((e) => e.name.toLowerCase() === q.trim().toLowerCase()) && (
          creating ? (
            <div className="mt-3 grid gap-2 rounded-2xl border p-3">
              <p className="font-semibold">New: {q.trim()}</p>
              <div className="flex flex-wrap gap-1.5">
                {MUSCLES.map((m) => (
                  <button key={m.id} type="button" data-variant="ghost" onClick={() => setNewMuscle(m.id)} className="rounded-full border px-2.5 py-1 text-xs" style={newMuscle === m.id ? { background: m.color, borderColor: m.color, color: "#fff" } : undefined}>{m.label}</button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {MEASURES.map((m) => (
                  <button key={m.id} type="button" data-variant="ghost" onClick={() => setNewMeasure(m.id)} className={cn("rounded-full border px-2.5 py-1 text-xs", newMeasure === m.id && "border-foreground bg-foreground text-background")}>{m.label}</button>
                ))}
              </div>
              <button type="button" data-variant="hero" disabled={pending} onClick={create} className="h-11 rounded-xl bg-[#12b76a] font-semibold text-white">Create and add</button>
            </div>
          ) : (
            <button type="button" data-variant="ghost" onClick={() => setCreating(true)} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed py-3 text-sm font-medium">
              <Plus className="size-4" /> Make a new exercise: &quot;{q.trim()}&quot;
            </button>
          )
        )}

        {multi && (
          <div className="sticky bottom-0 -mx-5 mt-3 bg-card px-5 pt-2">
            <button type="button" data-variant="hero" disabled={!picked.length} onClick={() => { onPick(picked); reset(); }} className="h-12 w-full rounded-xl bg-[#12b76a] font-semibold text-white disabled:opacity-40">
              Add {picked.length || ""} exercise{picked.length === 1 ? "" : "s"}
            </button>
          </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}
