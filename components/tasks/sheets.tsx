"use client";

import { useEffect, useState, useTransition } from "react";
import { motion } from "motion/react";
import { toast } from "sonner";
import { Archive, Bell, Check, Flag, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { patchTask, removeTask, saveCategory } from "@/app/tasks/actions";
import { AREAS, AREA_LABELS } from "@/lib/areas";
import { addDays, isoToLondonLocal } from "@/lib/dates";
import { CATEGORY_COLOURS, dueLabel, type Category, type Task } from "@/lib/tasks";
import { cn } from "@/lib/utils";

const isoWeekday = (d: string) => ((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;

export function TaskSheet({ task, cats, goals, today, onClose, onChange, onDeleted, onToggle }: {
  task: Task | null; cats: Category[]; goals: { id: string; title: string }[]; today: string;
  onClose: () => void; onChange: (id: string, change: Partial<Task>) => void; onDeleted: (id: string) => void; onToggle: (t: Task, done: boolean) => void;
}) {
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [, start] = useTransition();
  useEffect(() => {
    setTitle(task?.title ?? "");
    setNotes(task?.notes ?? "");
  }, [task?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!task) return null;
  const t = task;
  const save = (change: Partial<Task>, patch: Parameters<typeof patchTask>[1]) => {
    onChange(t.id, change);
    start(() => patchTask(t.id, patch));
  };
  const saturday = addDays(today, ((6 - isoWeekday(today) + 7) % 7) || 7);
  let monday = addDays(today, 8 - isoWeekday(today));
  if (monday === addDays(today, 1)) monday = addDays(monday, 7);
  const short = (d: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  const when = [
    { label: "☀️ Today", due: today },
    { label: "🌅 Tomorrow", due: addDays(today, 1) },
    { label: "🛋️ Weekend", due: saturday },
    { label: "📆 Next week", due: monday },
  ];
  const done = t.status === "done";

  return (
    <Drawer open onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>
        <DrawerTitle className="sr-only">Edit task</DrawerTitle>
        <DrawerDescription className="sr-only">Change the task, its date, category or importance.</DrawerDescription>

        <div className="flex items-start gap-3">
          <button type="button" data-variant="ghost" onClick={() => { onToggle(t, !done); if (!done) onClose(); }} aria-label={done ? "Mark not done" : "Mark done"} className="mt-1.5 flex size-8 flex-none items-center justify-center rounded-full border-2" style={{ borderColor: cats.find((c) => c.id === t.category_id)?.color ?? "#98a2b3", background: done ? "#12b76a" : "transparent" }}>
            {done && <Check className="size-4 text-white" />}
          </button>
          <textarea
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => title.trim() && title !== t.title && save({ title: title.trim() }, { title })}
            rows={1}
            aria-label="Task"
            className="min-h-0 flex-1 resize-none !border-0 !bg-transparent !p-0 text-xl font-semibold !shadow-none !ring-0"
            style={{ fieldSizing: "content" } as React.CSSProperties}
          />
        </div>

        <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">When</p>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {when.map((w) => {
            const on = t.due_date === w.due && !t.someday;
            return (
              <button key={w.label} type="button" data-variant="ghost" onClick={() => save({ due_date: w.due, someday: false }, { due: w.due })} className={cn("rounded-xl border px-3 py-2.5 text-left text-sm", on && "border-[#465fff] bg-[#465fff]/10 font-semibold")}>
                {w.label}<span className="block text-xs font-normal text-muted-foreground">{short(w.due)}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm text-muted-foreground">Pick a date
            <input type="date" value={t.due_date ?? ""} onChange={(e) => save({ due_date: e.target.value || null, someday: false }, { due: e.target.value || null })} className="!w-auto" />
          </label>
          <button type="button" data-variant="ghost" onClick={() => save({ due_date: null, someday: false }, { due: null, someday: false })} className={cn("rounded-full border px-3 py-1.5 text-sm", !t.due_date && !t.someday && "border-[#0ba5ec] bg-[#0ba5ec]/10 font-semibold")}>📥 No date</button>
          <button type="button" data-variant="ghost" onClick={() => save({ due_date: null, someday: true }, { someday: true })} className={cn("rounded-full border px-3 py-1.5 text-sm", t.someday && "border-[#7a5af8] bg-[#7a5af8]/10 font-semibold")}>🌙 Someday</button>
        </div>

        <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Category</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {cats.map((c) => {
            const on = t.category_id === c.id;
            return (
              <motion.button key={c.id} type="button" data-variant="ghost" whileTap={{ scale: 0.94 }} onClick={() => save({ category_id: on ? null : c.id }, { categoryId: on ? null : c.id })} className="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm" style={on ? { background: c.color, borderColor: c.color, color: "#fff", fontWeight: 600 } : { borderColor: `color-mix(in srgb, ${c.color} 40%, var(--border))` }}>
                {c.emoji} {c.name}
              </motion.button>
            );
          })}
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <button type="button" data-variant="ghost" onClick={() => save({ priority: t.priority === 1 ? 2 : 1 }, { priority: t.priority === 1 ? 2 : 1 })} className={cn("flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-medium", t.priority === 1 && "border-[#f04438] bg-[#f04438] text-white")}>
            <Flag className={cn("size-4", t.priority === 1 && "fill-white")} /> {t.priority === 1 ? "Important" : "Mark as important"}
          </button>
          <label className="flex items-center gap-2 rounded-xl border px-3 py-1.5 text-sm">
            <Bell className="size-4 flex-none text-muted-foreground" />
            <span className="flex-none text-muted-foreground">Remind me</span>
            <input
              type="datetime-local"
              defaultValue={isoToLondonLocal(t.remind_at)}
              key={t.id}
              onBlur={(e) => save({ remind_at: e.target.value ? e.target.value : null }, { remindAt: e.target.value || null })}
              className="min-w-0 flex-1 !border-0 !px-0 !shadow-none !ring-0"
            />
          </label>
        </div>

        <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Notes</p>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== (t.notes ?? "") && save({ notes: notes || null }, { notes: notes || null })} placeholder="Add details, links, phone numbers…" rows={3} className="mt-2 w-full" />

        {goals.length > 0 && (
          <label className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">🎯 Part of a goal
            <select value={t.goal_id ?? ""} onChange={(e) => save({ goal_id: e.target.value || null }, { goalId: e.target.value || null })} className="min-w-0 flex-1">
              <option value="">None</option>
              {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
            </select>
          </label>
        )}

        <div className="mt-6 flex items-center justify-between gap-3">
          <button type="button" data-variant="ghost" onClick={() => { if (!confirmDelete(t.title)) return; onDeleted(t.id); onClose(); start(() => removeTask(t.id)); toast("Task deleted"); }} className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm text-[#f04438] hover:bg-[#f04438]/10">
            <Trash2 className="size-4" /> Delete
          </button>
          <button type="button" data-variant="hero" onClick={onClose} className="h-11 rounded-xl bg-[#465fff] px-6 font-semibold text-white">Done</button>
        </div>
        <p className="mt-2 text-center text-xs text-muted-foreground">Changes save as you go.</p>
      </DrawerContent>
    </Drawer>
  );
}

// Two-tap delete without a browser pop-up: first tap arms it for 3 seconds.
let armed: string | null = null;
function confirmDelete(title: string) {
  if (armed === title) { armed = null; return true; }
  armed = title;
  toast("Tap Delete again to remove this task");
  setTimeout(() => { if (armed === title) armed = null; }, 3000);
  return false;
}

export function CategorySheet({ open, cats, onClose, onSaved }: { open: boolean; cats: Category[]; onClose: () => void; onSaved: (cats: Category[]) => void }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [, start] = useTransition();
  const active = cats.filter((c) => !c.archived);
  const hidden = cats.filter((c) => c.archived);

  function put(c: Category) {
    const exists = cats.some((x) => x.id === c.id);
    onSaved(exists ? cats.map((x) => (x.id === c.id ? c : x)) : [...cats, c]);
    start(async () => {
      const id = await saveCategory({ id: c.id.startsWith("new-") ? undefined : c.id, name: c.name, emoji: c.emoji, color: c.color, area: c.area, sort: c.sort, archived: c.archived });
      if (id && c.id.startsWith("new-")) onSaved([...cats.filter((x) => x.id !== c.id), { ...c, id }]);
    });
  }

  function addNew() {
    const c: Category = { id: `new-${Date.now()}`, name: "New category", emoji: "📁", color: CATEGORY_COLOURS[(cats.length * 3) % CATEGORY_COLOURS.length], area: "personal", sort: cats.length, archived: false };
    put(c);
    setEditing(c.id);
  }

  return (
    <Drawer open={open} onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>
        <DrawerTitle className="m-0 text-xl font-bold !text-foreground">Your categories</DrawerTitle>
        <DrawerDescription className="mt-1 text-sm text-muted-foreground">Name them your way: Family, Work, Home, Kids… Tap one to change its icon or colour.</DrawerDescription>
        <ul className="mt-4 grid gap-2">
          {active.map((c) => (
            <li key={c.id} className="rounded-2xl border" style={{ borderLeft: `4px solid ${c.color}` }}>
              <button type="button" data-variant="ghost" onClick={() => setEditing(editing === c.id ? null : c.id)} className="flex w-full items-center gap-3 px-3 py-3 text-left">
                <span className="flex size-9 items-center justify-center rounded-xl text-lg" style={{ background: `color-mix(in srgb, ${c.color} 18%, transparent)` }}>{c.emoji}</span>
                <span className="flex-1 font-medium">{c.name}</span>
                <span className="text-xs text-muted-foreground">{AREA_LABELS[c.area as keyof typeof AREA_LABELS]}</span>
              </button>
              {editing === c.id && <CategoryEditor c={c} onSave={put} />}
            </li>
          ))}
        </ul>
        <button type="button" data-variant="ghost" onClick={addNew} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed py-3 text-sm font-medium">
          <Plus className="size-4" /> Add a category
        </button>
        {hidden.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Hidden</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {hidden.map((c) => (
                <button key={c.id} type="button" data-variant="ghost" onClick={() => put({ ...c, archived: false })} className="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm text-muted-foreground">
                  <RotateCcw className="size-3.5" /> {c.emoji} {c.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <button type="button" data-variant="hero" onClick={onClose} className="mt-5 h-12 w-full rounded-xl bg-[#465fff] font-semibold text-white">Done</button>
      </DrawerContent>
    </Drawer>
  );
}

function CategoryEditor({ c, onSave }: { c: Category; onSave: (c: Category) => void }) {
  const [name, setName] = useState(c.name);
  const [emoji, setEmoji] = useState(c.emoji);
  return (
    <div className="grid gap-3 border-t px-3 pb-3 pt-3">
      <div className="flex gap-2">
        <input value={emoji} onChange={(e) => setEmoji(e.target.value)} onBlur={() => emoji.trim() && emoji !== c.emoji && onSave({ ...c, emoji: emoji.trim() })} aria-label="Icon" className="!w-14 text-center text-lg" />
        <input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== c.name && onSave({ ...c, name: name.trim() })} aria-label="Name" className="min-w-0 flex-1" onFocus={(e) => c.name === "New category" && e.target.select()} />
      </div>
      <div className="flex flex-wrap gap-2">
        {CATEGORY_COLOURS.map((col) => (
          <button key={col} type="button" data-variant="ghost" onClick={() => onSave({ ...c, color: col })} aria-label={`Colour ${col}`} className="flex size-8 items-center justify-center rounded-full" style={{ background: col, boxShadow: c.color === col ? `0 0 0 3px var(--card), 0 0 0 5px ${col}` : undefined }}>
            {c.color === col && <Check className="size-4 text-white" />}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm text-muted-foreground">Counts towards
        <select value={c.area} onChange={(e) => onSave({ ...c, area: e.target.value })} className="min-w-0 flex-1">
          {AREAS.map((a) => <option key={a} value={a}>{AREA_LABELS[a]}</option>)}
        </select>
      </label>
      <button type="button" data-variant="ghost" onClick={() => onSave({ ...c, archived: true })} className="flex items-center gap-1.5 justify-self-start text-sm text-muted-foreground hover:text-[#f04438]">
        <Archive className="size-4" /> Hide this category (its tasks stay)
      </button>
    </div>
  );
}
