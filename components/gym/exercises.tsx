"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { toast, Toaster } from "sonner";
import { ArrowLeft, Eye, EyeOff, Plus, Search, Trophy } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { saveExercise } from "@/app/workouts/actions";
import { MEASURES, MUSCLE, MUSCLES, type Exercise } from "@/lib/gym";
import { cn } from "@/lib/utils";

export type ExStat = { last: string | null; best: number | null; sessions: number };

export function ExerciseLibrary({ initial, stats }: { initial: Exercise[]; stats: Record<string, ExStat> }) {
  const [list, setList] = useState(initial);
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState("all");
  const [showHidden, setShowHidden] = useState(false);
  const [edit, setEdit] = useState<Exercise | null>(null);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return list
      .filter((e) => (showHidden ? e.archived : !e.archived) && (muscle === "all" || e.muscle === muscle) && (!s || e.name.toLowerCase().includes(s)))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [list, q, muscle, showHidden]);
  const hiddenCount = list.filter((e) => e.archived).length;

  return (
    <div>
      <Toaster position="bottom-center" richColors offset={90} />
      <div className="mb-4 flex items-center gap-2">
        <Link href="/workouts" className="flex size-10 flex-none items-center justify-center rounded-full border" aria-label="Back to Gym"><ArrowLeft className="size-5" /></Link>
        <div className="min-w-0 flex-1">
          <h1 className="m-0 text-2xl font-bold">My exercises</h1>
          <p className="text-sm text-muted-foreground">Rename, change or hide any exercise. Hidden ones keep their history.</p>
        </div>
        <button type="button" data-variant="hero" onClick={() => setEdit({ id: "", name: q.trim(), muscle: "full_body", measure: "weight_reps", archived: false })} className="flex h-10 flex-none items-center gap-1 rounded-full bg-[#12b76a] px-4 text-sm font-semibold text-white"><Plus className="size-4" /> New</button>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search exercises" className="w-full !pl-9" />
      </div>
      <div className="no-scrollbar -mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {[{ id: "all", label: "All", color: "#101828" }, ...MUSCLES].map((m) => (
          <button key={m.id} type="button" data-variant="ghost" onClick={() => setMuscle(m.id)} className="flex-none rounded-full border px-3 py-1 text-xs font-medium" style={muscle === m.id ? { background: m.color, borderColor: m.color, color: "#fff" } : undefined}>{m.label}</button>
        ))}
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {shown.map((e) => {
          const s = stats[e.id];
          const m = MUSCLE[e.muscle];
          return (
            <motion.button layout key={e.id} type="button" data-variant="ghost" whileTap={{ scale: 0.98 }} onClick={() => setEdit(e)} className={cn("flex items-center gap-3 rounded-2xl border bg-card p-3 text-left shadow-xs", e.archived && "opacity-60")}>
              <span className="flex size-10 flex-none items-center justify-center rounded-xl text-xs font-bold text-white" style={{ background: m?.color }}>{e.name.slice(0, 2).toUpperCase()}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{e.name}</span>
                <span className="block text-xs text-muted-foreground">{m?.label} · {MEASURES.find((x) => x.id === e.measure)?.label}{s?.sessions ? ` · ${s.sessions} session${s.sessions === 1 ? "" : "s"}` : ""}</span>
              </span>
              {s?.best ? (
                <span className="flex flex-none items-center gap-1 rounded-full bg-[#f79009]/10 px-2 py-1 text-xs font-semibold text-[#b54708]"><Trophy className="size-3.5" /> {s.best} kg</span>
              ) : null}
            </motion.button>
          );
        })}
      </div>
      {shown.length === 0 && <p className="mt-6 text-center text-sm text-muted-foreground">{showHidden ? "No hidden exercises." : "Nothing found. Press New to add it."}</p>}

      {(hiddenCount > 0 || showHidden) && (
        <button type="button" data-variant="ghost" onClick={() => setShowHidden((v) => !v)} className="mx-auto mt-4 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted">
          {showHidden ? <><Eye className="size-4" /> Show my exercises</> : <><EyeOff className="size-4" /> Hidden ({hiddenCount})</>}
        </button>
      )}

      {edit && (
        <ExerciseSheet
          key={edit.id || "new"}
          item={edit}
          stat={stats[edit.id]}
          onClose={() => setEdit(null)}
          onSaved={(e) => setList((l) => (l.some((x) => x.id === e.id) ? l.map((x) => (x.id === e.id ? e : x)) : [...l, e]))}
        />
      )}
    </div>
  );
}

function ExerciseSheet({ item, stat, onClose, onSaved }: { item: Exercise; stat?: ExStat; onClose: () => void; onSaved: (e: Exercise) => void }) {
  const [e, setE] = useState(item);
  const [pending, start] = useTransition();

  function save(next: Exercise, msg: string) {
    if (!next.name.trim()) {
      toast.error("Give it a name first");
      return;
    }
    start(async () => {
      const id = await saveExercise({ ...next, id: next.id || undefined });
      if (!id) return void toast.error("Couldn't save. Try again.");
      onSaved({ ...next, name: next.name.trim(), id });
      toast.success(msg);
      onClose();
    });
  }

  return (
    <Drawer open onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>
        <DrawerTitle className="m-0 text-xl font-bold !text-foreground">{e.id ? "Edit exercise" : "New exercise"}</DrawerTitle>
        <DrawerDescription className="sr-only">Name, muscle group and how it is measured.</DrawerDescription>
        {stat?.sessions ? (
          <p className="mt-1 text-sm text-muted-foreground">Done in {stat.sessions} session{stat.sessions === 1 ? "" : "s"}{stat.last ? `, last on ${new Date(stat.last).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}{stat.best ? ` · best estimated 1 rep ${stat.best} kg` : ""}.</p>
        ) : null}

        <p className="mt-4 text-sm font-semibold">1. Name</p>
        <input autoFocus={!e.id} value={e.name} onChange={(ev) => setE({ ...e, name: ev.target.value })} placeholder="e.g. Hack squat" className="mt-1 w-full" />

        <p className="mt-4 text-sm font-semibold">2. Main muscle</p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {MUSCLES.map((m) => (
            <button key={m.id} type="button" data-variant="ghost" onClick={() => setE({ ...e, muscle: m.id })} className="rounded-full border px-3 py-1.5 text-sm" style={e.muscle === m.id ? { background: m.color, borderColor: m.color, color: "#fff" } : undefined}>{m.label}</button>
          ))}
        </div>

        <p className="mt-4 text-sm font-semibold">3. How do you measure it?</p>
        <div className="mt-1 grid grid-cols-2 gap-1.5">
          {MEASURES.map((m) => (
            <button key={m.id} type="button" data-variant="ghost" onClick={() => setE({ ...e, measure: m.id })} className={cn("rounded-xl border px-3 py-2 text-sm", e.measure === m.id && "border-foreground bg-foreground font-semibold text-background")}>{m.label}</button>
          ))}
        </div>

        <div className="sticky bottom-0 -mx-5 mt-5 flex gap-2 bg-card px-5 pt-2">
          {e.id && (
            <button type="button" data-variant="ghost" disabled={pending} onClick={() => save({ ...e, archived: !e.archived }, e.archived ? "Back in your list" : "Hidden. Its history is kept.")} className="flex h-12 items-center gap-1.5 rounded-xl px-4 text-sm text-muted-foreground hover:bg-muted">
              {e.archived ? <><Eye className="size-4" /> Show again</> : <><EyeOff className="size-4" /> Hide</>}
            </button>
          )}
          <button type="button" data-variant="hero" disabled={pending} onClick={() => save(e, "Saved")} className="h-12 flex-1 rounded-xl bg-[#12b76a] font-semibold text-white">Save</button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
