"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, Pencil, Plus, Send, Trash2, X } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { patchPerson, removePerson } from "@/app/events/actions";
import { MONTHS, RELATION, zodiac, type Gift, type Person } from "@/lib/events";
import { cn } from "@/lib/utils";
import { Avatar, turnsLabel, whenLabel, type PersonUp } from "./board";

const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

export function PersonSheet({ p, up, today, onClose, onChange, onEdit, onWish, onDeleted }: {
  p: Person; up: PersonUp | null; today: string; onClose: () => void; onChange: (c: Partial<Person>) => void; onEdit: () => void; onWish: () => void; onDeleted: () => void;
}) {
  const [gifts, setGifts] = useState<Gift[]>(p.gifts);
  const [draft, setDraft] = useState("");
  const [sure, setSure] = useState(false);
  const [, start] = useTransition();
  const z = p.kind === "birthday" ? zodiac(p.month, p.day) : null;
  const r = RELATION[p.relation ?? ""];
  const age = p.kind === "birthday" && p.year ? Number(today.slice(0, 4)) - p.year - (today.slice(5) < `${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}` ? 1 : 0) : null;

  function saveGifts(next: Gift[]) {
    setGifts(next);
    onChange({ gifts: next });
    start(async () => { if (!(await patchPerson(p.id, { gifts: next }))) toast.error("Couldn't save. Try again."); });
  }

  return (
    <Drawer open onOpenChange={(o) => !o && onClose()}>
      <DrawerContent className="max-h-[92dvh]">
        <div className="flex flex-col items-center text-center">
          <Avatar p={p} size={84} />
          <DrawerTitle className="m-0 mt-2 text-2xl font-bold !text-foreground">{p.title}</DrawerTitle>
          <DrawerDescription className="text-sm text-muted-foreground">
            {p.day} {MONTHS[p.month - 1]}{p.year ? ` ${p.year}` : ""}{r ? ` · ${r.emoji} ${r.label}` : ""}
          </DrawerDescription>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <Tile value={up ? (up.daysUntil === 0 ? "Today" : up.daysUntil) : "Past"} label={up && up.daysUntil > 0 ? "days to go" : up ? "🎉" : "one-off"} />
          <Tile value={up ? fmt(up.date, { weekday: "short" }) : "–"} label={up ? `on ${fmt(up.date, { day: "numeric", month: "short" })}` : ""} />
          <Tile value={age != null ? age : up && turnsLabel(up) ? up.years : z ? z.sign : "–"} label={age != null ? (up?.years ? `turns ${up.years} next` : "years old") : up && turnsLabel(up) ? "years" : z ? z.name : ""} />
        </div>
        {z && age != null && <p className="mt-1 text-center text-xs text-muted-foreground">{z.sign} {z.name}</p>}

        {up && (
          <button type="button" data-variant="hero" onClick={onWish} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#ee46bc] font-semibold text-white">
            <Send className="size-4" /> {p.wished_years.includes(Number(up.date.slice(0, 4))) ? "Wished ✓ · send another" : up.daysUntil === 0 ? "Send wishes now" : `Send wishes (${whenLabel(up.daysUntil).toLowerCase()})`}
          </button>
        )}

        <p className="mt-5 text-sm font-semibold">🎁 Gift ideas</p>
        <ul className="mt-1 grid gap-1">
          {gifts.map((g, i) => (
            <li key={i} className="flex items-center gap-2 rounded-xl bg-muted/50 px-2 py-1.5">
              <button type="button" data-variant="ghost" onClick={() => saveGifts(gifts.map((x, k) => (k === i ? { ...x, done: !x.done } : x)))} aria-label={g.done ? "Not bought" : "Bought"} className={cn("flex size-6 flex-none items-center justify-center rounded-full border-2", g.done && "border-[#12b76a] bg-[#12b76a] text-white")}>{g.done && <Check className="size-3.5" />}</button>
              <span className={cn("min-w-0 flex-1 text-sm", g.done && "text-muted-foreground line-through")} style={{ whiteSpace: "normal" }}>{g.text}</span>
              <button type="button" data-variant="ghost" onClick={() => saveGifts(gifts.filter((_, k) => k !== i))} aria-label="Remove" className="rounded-full p-1 text-muted-foreground hover:bg-muted"><X className="size-4" /></button>
            </li>
          ))}
        </ul>
        <form className="mt-1 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) { saveGifts([...gifts, { text: draft.trim(), done: false }]); setDraft(""); } }}>
          <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="e.g. Book by her favourite author" className="min-w-0 flex-1" />
          <button type="submit" data-variant="ghost" disabled={!draft.trim()} className="flex flex-none items-center gap-1 rounded-xl border px-3 text-sm font-medium disabled:opacity-40"><Plus className="size-4" /> Add</button>
        </form>

        {p.notes && (
          <>
            <p className="mt-5 text-sm font-semibold">Notes</p>
            <p className="mt-1 rounded-xl bg-muted/50 px-3 py-2 text-sm" style={{ whiteSpace: "pre-wrap" }}>{p.notes}</p>
          </>
        )}
        <p className="mt-4 text-xs text-muted-foreground">Email reminder {p.remind_days === 0 ? "on the day" : `${p.remind_days} day${p.remind_days === 1 ? "" : "s"} before and on the day`}.</p>

        <div className="mt-5 flex gap-2 border-t pt-4">
          <button type="button" data-variant="ghost" onClick={onEdit} className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border text-sm font-medium"><Pencil className="size-4" /> Edit</button>
          <button type="button" data-variant="ghost" onClick={() => { if (!sure) return setSure(true); onDeleted(); start(() => removePerson(p.id)); toast("Deleted"); }} className={cn("flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border text-sm font-medium text-[#f04438]", sure && "border-[#f04438] bg-[#f04438] text-white")}>
            <Trash2 className="size-4" /> {sure ? "Tap again to delete" : "Delete"}
          </button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function Tile({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div className="rounded-2xl bg-muted/60 px-1 py-2.5">
      <p className="text-xl font-bold tabular-nums">{value}</p>
      <p className="text-[11px] text-muted-foreground">{label}</p>
    </div>
  );
}
