"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ChevronDown } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { savePerson } from "@/app/events/actions";
import { KINDS_V2, MONTHS, RELATIONS, defaultMessage, personColour, type Person } from "@/lib/events";
import { cn } from "@/lib/utils";
import { Avatar } from "./board";

export const blankPerson = (): Person => ({
  id: "", title: "", kind: "birthday", month: 1, day: 1, year: null, repeats: "yearly", remind_days: 7, notes: null,
  relation: null, emoji: null, color: null, phone: null, gifts: [], wished_years: [], message: null,
});

const REMIND = [[0, "On the day"], [1, "1 day"], [3, "3 days"], [7, "1 week"], [14, "2 weeks"], [30, "1 month"]] as const;
const EMOJIS = ["", "👩", "👨", "👧", "👦", "👵", "👴", "👶", "💑", "🧑‍💼", "🐶", "🎂", "💍", "⭐"];

export function PersonEditor({ initial, onClose, onSaved }: { initial: Person; onClose: () => void; onSaved: (p: Person) => void }) {
  const [p, setP] = useState<Person>(initial);
  const [yearText, setYearText] = useState(initial.year ? String(initial.year) : "");
  const [pending, start] = useTransition();
  const set = (c: Partial<Person>) => setP((x) => ({ ...x, ...c }));
  const daysIn = new Date(Date.UTC(2024, p.month, 0)).getUTCDate(); // leap year so 29 Feb is allowed
  const col = personColour(p.title ? p : { ...p, title: "?" });

  function save() {
    if (!p.title.trim()) return void toast.error("Add a name first");
    const year = Number(yearText) >= 1900 && Number(yearText) <= 2100 ? Number(yearText) : null;
    if (p.repeats === "once" && !year) return void toast.error("A one-off date needs a year");
    const out: Person = { ...p, title: p.title.trim(), year, day: Math.min(p.day, daysIn) };
    start(async () => {
      const id = await savePerson({ ...out, id: out.id || undefined });
      if (!id) return void toast.error("Couldn't save. Try again.");
      onSaved({ ...out, id });
      toast.success(initial.id ? "Saved" : `${out.title} added 🎉`);
      onClose();
    });
  }

  return (
    <Drawer open onOpenChange={(o) => !o && onClose()}>
      <DrawerContent className="h-[92dvh]">
        <DrawerTitle className="m-0 text-xl font-bold !text-foreground">{initial.id ? "Edit" : "Add a birthday or date"}</DrawerTitle>
        <DrawerDescription className="sr-only">Name, date, who they are and reminders.</DrawerDescription>

        <p className="mt-4 text-sm font-semibold">1. Whose day is it?</p>
        <div className="mt-1 flex items-center gap-2">
          <Avatar p={{ ...p, title: p.title || "?" }} size={44} />
          <input autoFocus={!initial.id} value={p.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Sara, or Mum and Dad" className="min-w-0 flex-1" />
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {KINDS_V2.map((k) => (
            <button key={k.id} type="button" data-variant="ghost" onClick={() => set({ kind: k.id })} className="flex flex-col items-center rounded-xl border py-2 text-xs" style={p.kind === k.id ? { background: col, borderColor: col, color: "#fff", fontWeight: 600 } : undefined}>
              <span className="text-lg">{k.emoji}</span>{k.label}
            </button>
          ))}
        </div>

        <p className="mt-5 text-sm font-semibold">2. Which day?</p>
        <div className="mt-1 grid grid-cols-6 gap-1">
          {MONTHS.map((m, i) => (
            <button key={m} type="button" data-variant="ghost" onClick={() => set({ month: i + 1 })} className="rounded-lg border py-1.5 text-xs" style={p.month === i + 1 ? { background: col, borderColor: col, color: "#fff", fontWeight: 600 } : undefined}>{m.slice(0, 3)}</button>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-8 gap-1">
          {Array.from({ length: daysIn }, (_, i) => i + 1).map((d) => (
            <button key={d} type="button" data-variant="ghost" onClick={() => set({ day: d })} className="rounded-lg py-1.5 text-sm tabular-nums hover:bg-muted" style={p.day === d ? { background: col, color: "#fff", fontWeight: 700 } : undefined}>{d}</button>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <input value={yearText} onChange={(e) => setYearText(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" placeholder="Year (optional)" className="!w-40" aria-label="Year" />
          <span className="text-xs text-muted-foreground" style={{ whiteSpace: "normal" }}>Add the year to see their age.</span>
        </div>

        <p className="mt-5 text-sm font-semibold">3. Who are they to you?</p>
        <div className="mt-1 grid grid-cols-4 gap-1.5">
          {RELATIONS.map((r) => (
            <button key={r.id} type="button" data-variant="ghost" onClick={() => set({ relation: p.relation === r.id ? null : r.id })} className="flex flex-col items-center rounded-xl border py-2 text-xs" style={p.relation === r.id ? { background: r.color, borderColor: r.color, color: "#fff", fontWeight: 600 } : undefined}>
              <span className="text-lg">{r.emoji}</span>{r.label}
            </button>
          ))}
        </div>

        <p className="mt-5 text-sm font-semibold">4. Remind me by email</p>
        <div className="no-scrollbar mt-1 flex gap-1.5 overflow-x-auto">
          {REMIND.map(([v, l]) => (
            <button key={v} type="button" data-variant="ghost" onClick={() => set({ remind_days: v })} className="flex-none rounded-full border px-3 py-1.5 text-sm" style={p.remind_days === v ? { background: col, borderColor: col, color: "#fff", fontWeight: 600 } : undefined}>{v === 0 ? l : `${l} before`}</button>
          ))}
        </div>

        <details className="group mt-5 rounded-2xl border p-3">
          <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold">More (optional) <ChevronDown className="size-4 transition-transform group-open:rotate-180" /></summary>
          <p className="mt-3 text-sm text-muted-foreground">Picture</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {EMOJIS.map((e) => (
              <button key={e || "none"} type="button" data-variant="ghost" onClick={() => set({ emoji: e || null })} className={cn("flex size-9 items-center justify-center rounded-lg border text-lg", (p.emoji ?? "") === e && "border-foreground bg-muted")}>{e || <span className="text-[10px] font-bold">AB</span>}</button>
            ))}
          </div>
          <label className="mt-3 block text-sm text-muted-foreground">Phone (to open WhatsApp or Messages)
            <input value={p.phone ?? ""} onChange={(e) => set({ phone: e.target.value })} inputMode="tel" placeholder="07700 900123" className="mt-1 w-full" />
          </label>
          <label className="mt-3 block text-sm text-muted-foreground">Your wish message
            <textarea value={p.message ?? ""} onChange={(e) => set({ message: e.target.value })} rows={2} placeholder={defaultMessage({ title: p.title || "Sara", kind: p.kind }, null)} className="mt-1 w-full" />
          </label>
          <label className="mt-3 block text-sm text-muted-foreground">Notes
            <textarea value={p.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} rows={2} placeholder="Likes chocolate, call in the morning" className="mt-1 w-full" />
          </label>
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={p.repeats === "once"} onChange={(e) => set({ repeats: e.target.checked ? "once" : "yearly" })} className="!w-auto" /> Just once, not every year (needs a year)
          </label>
        </details>

        <div className="sticky bottom-0 -mx-5 mt-5 bg-card px-5 pt-2">
          <button type="button" data-variant="hero" disabled={pending} onClick={save} className="h-12 w-full rounded-xl font-semibold text-white disabled:opacity-60" style={{ background: col }}>{initial.id ? "Save" : "Add"}</button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
