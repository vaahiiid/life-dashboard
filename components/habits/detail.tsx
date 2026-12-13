"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { ExternalLink, Flame, Moon, Pause, Pencil, Play, Trash2, Trophy, Zap } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { removeHabit, setArchived } from "@/app/habits/actions";
import { addDays } from "@/lib/dates";
import { fmtNum, goalLabel, habitColour, isDone, mondayOfDay, scheduledOn, strength, streaks, WEEKDAY_SHORT, type Check, type Habit } from "@/lib/habits";
import { cn } from "@/lib/utils";

const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

export function HabitDetail({ h, today, day, days, onClose, onWrite, onEdit, onArchived, onDeleted }: {
  h: Habit; today: string; day: string; days: Record<string, Check>; onClose: () => void;
  onWrite: (d: string, c: Check | null) => void; onEdit: () => void; onArchived: (a: boolean) => void; onDeleted: () => void;
}) {
  const col = habitColour(h);
  const st = streaks(h, days, today);
  const power = strength(h, days, today);
  const total = Object.values(days).filter(isDone).length;
  const c = days[day];
  const [note, setNote] = useState(c?.note ?? "");
  const [amount, setAmount] = useState(c?.count != null ? String(c.count) : "");
  const [sure, setSure] = useState(false);
  const [, start] = useTransition();

  // last 30 days rate
  let due30 = 0, hit30 = 0;
  for (let i = 0; i < 30; i++) {
    const d = addDays(today, -i);
    if (new Date(`${d}T23:59:59Z`) < new Date(h.created_at) && !days[d]) continue;
    if (days[d]?.status === "skip") continue;
    if (isDone(days[d])) { hit30++; due30++; } else if (!h.times_per_week && scheduledOn(h, d) && d !== today) due30++;
  }

  // heatmap: 26 weeks, Monday rows
  const weeks = 26;
  const start0 = addDays(mondayOfDay(today), -7 * (weeks - 1));
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { scroller.current?.scrollTo({ left: 9999 }); }, []);

  const notes = Object.entries(days).filter(([, v]) => v.note).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 5);

  function cycle(d: string) {
    const v = days[d];
    if (!v) onWrite(d, { status: "done", count: h.target > 1 ? h.target : null, note: null });
    else if (isDone(v)) onWrite(d, { status: "skip", count: null, note: v.note });
    else onWrite(d, null);
  }

  return (
    <Drawer open onOpenChange={(o) => !o && onClose()}>
      <DrawerContent className="h-[92dvh]">
        <div className="flex items-center gap-3">
          <span className="flex size-14 flex-none items-center justify-center rounded-2xl text-3xl" style={{ background: `color-mix(in srgb, ${col} 15%, transparent)` }}>{h.emoji ?? "⭐"}</span>
          <div className="min-w-0 flex-1">
            <DrawerTitle className="m-0 truncate text-xl font-bold !text-foreground">{h.title}</DrawerTitle>
            <DrawerDescription className="text-sm text-muted-foreground">{goalLabel(h)}{h.minutes ? ` · ${h.minutes} min` : ""}</DrawerDescription>
          </div>
          <button type="button" data-variant="ghost" onClick={onEdit} className="flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm font-medium"><Pencil className="size-3.5" /> Edit</button>
        </div>
        {h.identity && <p className="mt-3 rounded-xl px-3 py-2 text-sm italic" style={{ background: `color-mix(in srgb, ${col} 10%, transparent)`, whiteSpace: "normal" }}>“{h.identity}”</p>}

        <div className="mt-4 grid grid-cols-4 gap-2 text-center">
          <Tile icon={<Flame className="size-4 text-[#f79009]" />} value={st.current} label={st.unit === "week" ? "week streak" : "day streak"} />
          <Tile icon={<Trophy className="size-4 text-[#eab308]" />} value={st.best} label="best" />
          <Tile icon={<Zap className="size-4" style={{ color: col }} />} value={`${power}%`} label="strength" />
          <Tile value={due30 ? `${Math.round((hit30 / due30) * 100)}%` : "–"} label="last 30 days" />
        </div>
        <p className="mt-1.5 text-[11px] text-muted-foreground" style={{ whiteSpace: "normal" }}>Strength goes up slowly when you keep going and only drops a little when you miss once, so one bad day doesn&apos;t wipe out your progress.</p>

        <p className="mt-5 text-sm font-semibold">{day === today ? "Today" : fmt(day, { weekday: "long", day: "numeric", month: "short" })}</p>
        {h.target > 1 && (
          <div className="mt-1 flex items-center gap-2">
            <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.,]/g, ""))} inputMode="decimal" placeholder="0" className="!w-24 text-center font-semibold" aria-label="Amount done" />
            <span className="text-sm text-muted-foreground">of {fmtNum(h.target)} {h.unit ?? "times"}</span>
            <button type="button" data-variant="hero" onClick={() => {
              const n = Number(amount.replace(",", "."));
              onWrite(day, n >= h.target ? { status: "done", count: n, note: c?.note ?? null } : n > 0 ? { status: "partial", count: n, note: c?.note ?? null } : null);
              toast.success("Saved");
            }} className="ml-auto h-10 rounded-xl px-4 text-sm font-semibold text-white" style={{ background: col }}>Save</button>
          </div>
        )}
        <div className="mt-2 flex gap-2">
          {c?.status === "skip" ? (
            <button type="button" data-variant="ghost" onClick={() => onWrite(day, null)} className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border text-sm font-medium"><Moon className="size-4" /> Undo rest day</button>
          ) : (
            <button type="button" data-variant="ghost" onClick={() => { onWrite(day, { status: "skip", count: null, note: c?.note ?? null }); toast("Rest day. Your streak is safe."); }} className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border text-sm font-medium"><Moon className="size-4" /> Rest day (skip)</button>
          )}
          {h.link && <a href={h.link} target="_blank" rel="noreferrer" className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border text-sm font-medium"><ExternalLink className="size-4" /> Open app</a>}
        </div>
        <div className="mt-2 flex gap-2">
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for this day (optional)" className="min-w-0 flex-1" />
          <button type="button" data-variant="ghost" disabled={note === (c?.note ?? "")} onClick={() => {
            onWrite(day, c ? { ...c, note: note || null } : { status: "partial", count: 0, note: note || null });
            toast.success("Note saved");
          }} className="flex-none rounded-xl border px-3 text-sm font-medium disabled:opacity-40">Save note</button>
        </div>

        <p className="mt-5 text-sm font-semibold">Last 6 months</p>
        <p className="text-xs text-muted-foreground">Tap a day to fill in what you forgot: done → rest day → clear.</p>
        <div ref={scroller} className="no-scrollbar mt-2 overflow-x-auto">
          <div className="flex gap-[3px]">
            <div className="mr-1 grid grid-rows-7 gap-[3px] text-[9px] text-muted-foreground">
              {WEEKDAY_SHORT.map((d, i) => <span key={d} className="flex h-4 items-center">{i % 2 === 0 ? d[0] : ""}</span>)}
            </div>
            {Array.from({ length: weeks }, (_, w) => {
              const mon = addDays(start0, w * 7);
              return (
                <div key={mon} className="grid grid-rows-7 gap-[3px]">
                  {Array.from({ length: 7 }, (_, i) => {
                    const d = addDays(mon, i);
                    const v = days[d];
                    const future = d > today;
                    const bg = isDone(v) ? col : v?.status === "skip" ? "repeating-linear-gradient(45deg,#d0d5dd 0 2px,transparent 2px 4px)" : v?.status === "partial" ? `color-mix(in srgb, ${col} 40%, transparent)` : scheduledOn(h, d) ? "color-mix(in srgb, var(--foreground) 7%, transparent)" : "color-mix(in srgb, var(--foreground) 3%, transparent)";
                    return (
                      <button key={d} type="button" data-variant="ghost" disabled={future} onClick={() => cycle(d)} title={`${fmt(d, { weekday: "short", day: "numeric", month: "short" })}${v ? `: ${v.status === "skip" ? "rest day" : v.status}` : ""}`}
                        className={cn("size-4 rounded-[4px] disabled:opacity-0", d === today && "ring-2 ring-foreground/40")} style={{ background: bg }} />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">{total} time{total === 1 ? "" : "s"} done since you started.</p>

        {notes.length > 0 && (
          <>
            <p className="mt-5 text-sm font-semibold">Notes</p>
            <ul className="mt-1 grid gap-1">
              {notes.map(([d, v]) => <li key={d} className="rounded-xl bg-muted/60 px-3 py-2 text-sm" style={{ whiteSpace: "normal" }}><span className="text-xs text-muted-foreground">{fmt(d, { day: "numeric", month: "short" })} · </span>{v.note}</li>)}
            </ul>
          </>
        )}

        <div className="mt-6 flex gap-2 border-t pt-4">
          <button type="button" data-variant="ghost" onClick={() => { const a = !h.archived; onArchived(a); start(() => setArchived(h.id, a)); toast(a ? "Paused. Its history is kept." : "Back in your list"); onClose(); }} className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border text-sm font-medium">
            {h.archived ? <><Play className="size-4" /> Resume</> : <><Pause className="size-4" /> Pause</>}
          </button>
          <button type="button" data-variant="ghost" onClick={() => { if (!sure) { setSure(true); return; } onDeleted(); start(() => removeHabit(h.id)); toast("Habit deleted"); }} className={cn("flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border text-sm font-medium text-[#f04438]", sure && "border-[#f04438] bg-[#f04438] text-white")}>
            <Trash2 className="size-4" /> {sure ? "Tap again: delete with history" : "Delete"}
          </button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function Tile({ icon, value, label }: { icon?: React.ReactNode; value: React.ReactNode; label: string }) {
  return (
    <div className="rounded-2xl bg-muted/60 px-1 py-2">
      <p className="flex items-center justify-center gap-1 text-lg font-bold tabular-nums">{icon}{value}</p>
      <p className="text-[11px] text-muted-foreground">{label}</p>
    </div>
  );
}
