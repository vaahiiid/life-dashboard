import { MONTHS, type EventRow } from "@/lib/events";

const REMIND = [[0, "On the day only"], [1, "1 day before"], [2, "2 days before"], [3, "3 days before"], [7, "1 week before"], [14, "2 weeks before"], [30, "1 month before"]] as const;

/** The same fields for adding and editing an event. */
export function EventFields({ e }: { e?: EventRow }) {
  return (
    <div className="grid gap-3">
      <label className="grid gap-1 text-sm font-medium">What is it?<input name="title" defaultValue={e?.title} placeholder="e.g. Sara's birthday" required /></label>
      <div className="flex flex-wrap gap-2">
        <label className="text-xs">Type
          <select name="kind" defaultValue={e?.kind ?? "birthday"}>
            <option value="birthday">🎂 Birthday</option><option value="anniversary">💍 Anniversary</option><option value="other">📅 Other</option>
          </select>
        </label>
        <label className="text-xs">Day
          <select name="day" defaultValue={String(e?.day ?? 1)}>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
        </label>
        <label className="text-xs">Month
          <select name="month" defaultValue={String(e?.month ?? 1)}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
        </label>
        <label className="text-xs">Year (optional)<input name="year" defaultValue={e?.year ?? ""} inputMode="numeric" placeholder="e.g. 1994" style={{ width: 100 }} /></label>
      </div>
      <div className="flex flex-wrap gap-2">
        <label className="text-xs">Happens
          <select name="repeats" defaultValue={e?.repeats ?? "yearly"}><option value="yearly">Every year</option><option value="once">Just once (needs a year)</option></select>
        </label>
        <label className="text-xs">Remind me
          <select name="remind_days" defaultValue={String(e?.remind_days ?? 7)}>{REMIND.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </label>
      </div>
      <label className="grid gap-1 text-sm font-medium">Notes or gift ideas<textarea name="notes" defaultValue={e?.notes ?? ""} rows={2} placeholder="e.g. likes books, call in the morning" /></label>
      <p className="meta" style={{ whiteSpace: "normal" }}>Add the birth year to see their age. You'll get a reminder by email before the date and on the day.</p>
    </div>
  );
}
