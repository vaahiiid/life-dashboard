"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ChevronDown, Minus, Plus } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { saveHabit } from "@/app/habits/actions";
import { HABIT_COLOURS, HABIT_EMOJIS, HABIT_IDEAS, TIMES, WEEKDAY_SHORT, type Habit, type TimeOfDay } from "@/lib/habits";
import { cn } from "@/lib/utils";

export const blankHabit = (): Habit => ({
  id: "", title: "", emoji: "⭐", color: "#7a5af8", link: null, weekdays: [1, 2, 3, 4, 5, 6, 7], minutes: null, notes: null, archived: false,
  target: 1, unit: null, times_per_week: null, time_of_day: "anytime", identity: null, sort: 999, created_at: new Date().toISOString(),
});

const UNITS = ["times", "min", "pages", "glasses", "steps", "km", "reps"];
type Freq = "daily" | "days" | "weekly";

export function HabitEditor({ initial, onClose, onSaved }: { initial: Habit; onClose: () => void; onSaved: (h: Habit) => void }) {
  const [h, setH] = useState<Habit>(initial);
  const [freq, setFreq] = useState<Freq>(initial.times_per_week ? "weekly" : initial.weekdays.length === 7 ? "daily" : "days");
  const [targetText, setTargetText] = useState(String(initial.target));
  const [pickEmoji, setPickEmoji] = useState(false);
  const [pending, start] = useTransition();
  const set = (c: Partial<Habit>) => setH((x) => ({ ...x, ...c }));
  const col = h.color ?? "#7a5af8";

  function save() {
    if (!h.title.trim()) return void toast.error("Give your habit a name first");
    const target = Number(targetText.replace(",", ".")) || 1;
    const out: Habit = {
      ...h,
      title: h.title.trim(),
      target,
      unit: target > 1 || (h.unit && h.unit !== "times") ? h.unit : null,
      weekdays: freq === "daily" || freq === "weekly" ? [1, 2, 3, 4, 5, 6, 7] : h.weekdays.length ? h.weekdays : [1, 2, 3, 4, 5, 6, 7],
      times_per_week: freq === "weekly" ? h.times_per_week ?? 3 : null,
    };
    start(async () => {
      const id = await saveHabit({ ...out, id: out.id || undefined });
      if (!id) return void toast.error("Couldn't save. Try again.");
      onSaved({ ...out, id });
      toast.success(initial.id ? "Habit saved" : `${out.emoji ?? ""} ${out.title} added`);
      onClose();
    });
  }

  return (
    <Drawer open onOpenChange={(o) => !o && onClose()}>
      <DrawerContent className="h-[92dvh]">
        <DrawerTitle className="m-0 text-xl font-bold !text-foreground">{initial.id ? "Edit habit" : "New habit"}</DrawerTitle>
        <DrawerDescription className="sr-only">Name, how often, goal and time of day.</DrawerDescription>

        {!initial.id && (
          <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1">
            {HABIT_IDEAS.map((i) => (
              <button key={i.title} type="button" data-variant="ghost" onClick={() => {
                set({ title: i.title, emoji: i.emoji, color: i.color, unit: i.unit ?? null, time_of_day: i.time, times_per_week: i.perWeek ?? null, target: i.target ?? 1 });
                setTargetText(String(i.target ?? 1));
                setFreq(i.perWeek ? "weekly" : "daily");
              }} className="flex flex-none items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm hover:bg-muted">
                <span>{i.emoji}</span>{i.title}
              </button>
            ))}
          </div>
        )}

        <p className="mt-4 text-sm font-semibold">1. What&apos;s the habit?</p>
        <div className="mt-1 flex gap-2">
          <button type="button" data-variant="ghost" onClick={() => setPickEmoji((v) => !v)} className="flex size-11 flex-none items-center justify-center rounded-xl text-2xl" style={{ background: `color-mix(in srgb, ${col} 15%, transparent)` }} aria-label="Pick an emoji">{h.emoji ?? "⭐"}</button>
          <input autoFocus={!initial.id} value={h.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Brain training" className="min-w-0 flex-1" />
        </div>
        {pickEmoji && (
          <div className="mt-2 grid grid-cols-8 gap-1 rounded-2xl border p-2">
            {HABIT_EMOJIS.map((e) => (
              <button key={e} type="button" data-variant="ghost" onClick={() => { set({ emoji: e }); setPickEmoji(false); }} className={cn("rounded-lg py-1.5 text-xl hover:bg-muted", h.emoji === e && "bg-muted")}>{e}</button>
            ))}
          </div>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          {HABIT_COLOURS.map((c) => (
            <button key={c} type="button" data-variant="ghost" onClick={() => set({ color: c })} aria-label={`Colour ${c}`} className="size-6 rounded-full ring-offset-2 ring-offset-card" style={{ background: c, boxShadow: h.color === c ? `0 0 0 2px var(--card), 0 0 0 4px ${c}` : undefined }} />
          ))}
        </div>

        <p className="mt-5 text-sm font-semibold">2. How often?</p>
        <div className="mt-1 grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
          {([["daily", "Every day"], ["days", "Some days"], ["weekly", "X a week"]] as const).map(([id, label]) => (
            <button key={id} type="button" data-variant="ghost" onClick={() => setFreq(id)} className={cn("rounded-lg py-2 text-sm", freq === id ? "bg-card font-semibold shadow-xs" : "text-muted-foreground")}>{label}</button>
          ))}
        </div>
        {freq === "days" && (
          <div className="mt-2 grid grid-cols-7 gap-1">
            {WEEKDAY_SHORT.map((d, i) => {
              const on = h.weekdays.includes(i + 1);
              return <button key={d} type="button" data-variant="ghost" onClick={() => set({ weekdays: on ? h.weekdays.filter((x) => x !== i + 1) : [...h.weekdays, i + 1].sort() })} className="rounded-xl border py-2 text-sm" style={on ? { background: col, borderColor: col, color: "#fff", fontWeight: 600 } : undefined}>{d.slice(0, 2)}</button>;
            })}
          </div>
        )}
        {freq === "weekly" && (
          <div className="mt-2 flex items-center gap-3">
            <Stepper value={h.times_per_week ?? 3} min={1} max={7} onChange={(v) => set({ times_per_week: v })} />
            <span className="text-sm text-muted-foreground">times a week, on any days</span>
          </div>
        )}

        <p className="mt-5 text-sm font-semibold">3. Goal each time</p>
        <div className="mt-1 flex items-center gap-2">
          <input value={targetText} onChange={(e) => setTargetText(e.target.value.replace(/[^0-9.,]/g, ""))} inputMode="decimal" className="!w-24 text-center font-semibold" aria-label="Goal amount" />
          <div className="no-scrollbar flex min-w-0 flex-1 gap-1.5 overflow-x-auto">
            {UNITS.map((u) => {
              const on = (h.unit ?? "times") === u;
              return <button key={u} type="button" data-variant="ghost" onClick={() => set({ unit: u === "times" ? null : u })} className="flex-none rounded-full border px-3 py-1.5 text-sm" style={on ? { background: col, borderColor: col, color: "#fff" } : undefined}>{u}</button>;
            })}
          </div>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">Keep it small. 1 is fine. Times and glasses: each tap adds 1. Minutes, pages or steps: one tap marks it done, and you can type the exact amount in the habit.</p>

        <p className="mt-5 text-sm font-semibold">4. When?</p>
        <div className="mt-1 grid grid-cols-4 gap-1.5">
          {TIMES.map((t) => (
            <button key={t.id} type="button" data-variant="ghost" onClick={() => set({ time_of_day: t.id as TimeOfDay })} className="flex flex-col items-center rounded-xl border py-2 text-xs" style={h.time_of_day === t.id ? { background: col, borderColor: col, color: "#fff", fontWeight: 600 } : undefined}>
              <span className="text-lg">{t.emoji}</span>{t.label}
            </button>
          ))}
        </div>

        <details className="group mt-5 rounded-2xl border p-3">
          <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold">More (optional) <ChevronDown className="size-4 transition-transform group-open:rotate-180" /></summary>
          <label className="mt-3 block text-sm text-muted-foreground">Who you want to become
            <input value={h.identity ?? ""} onChange={(e) => set({ identity: e.target.value })} placeholder="I am someone who trains their brain" className="mt-1 w-full" />
          </label>
          <label className="mt-3 block text-sm text-muted-foreground">Link to an app or website
            <input value={h.link ?? ""} onChange={(e) => set({ link: e.target.value })} placeholder="https://..." inputMode="url" className="mt-1 w-full" />
          </label>
          <label className="mt-3 block text-sm text-muted-foreground">Notes
            <textarea value={h.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} rows={2} placeholder="After coffee, at my desk" className="mt-1 w-full" />
          </label>
        </details>

        <div className="sticky bottom-0 -mx-5 mt-5 bg-card px-5 pt-2">
          <button type="button" data-variant="hero" disabled={pending} onClick={save} className="h-12 w-full rounded-xl font-semibold text-white disabled:opacity-60" style={{ background: col }}>{initial.id ? "Save" : "Add habit"}</button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function Stepper({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center rounded-xl border">
      <button type="button" data-variant="ghost" onClick={() => onChange(Math.max(min, value - 1))} className="p-2.5" aria-label="Less"><Minus className="size-4" /></button>
      <span className="w-8 text-center text-lg font-bold tabular-nums">{value}</span>
      <button type="button" data-variant="ghost" onClick={() => onChange(Math.min(max, value + 1))} className="p-2.5" aria-label="More"><Plus className="size-4" /></button>
    </div>
  );
}
