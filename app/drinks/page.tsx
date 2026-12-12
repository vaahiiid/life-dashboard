import { X } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatTime, londonToday } from "@/lib/dates";
import { loadDrinkDay, loadDrinkTypes } from "@/lib/drinks";
import { DrinkPanel } from "@/components/drink-panel";
import { Progress } from "@/components/ui/progress";
import { addType, deleteLog, removeType, restoreType, saveDrinkGoals, updateType } from "./actions";
import { Nav } from "../nav";

export default async function DrinksPage() {
  const today = londonToday();
  const supabase = await createClient();
  const [types, day] = await Promise.all([loadDrinkTypes(supabase), loadDrinkDay(supabase, today)]);
  const active = types.filter((t) => !t.archived);
  const hidden = types.filter((t) => t.archived);
  const maxWeek = Math.max(day.goal, ...day.week.map((w) => w.water));
  const daysHit = day.week.filter((w) => w.water >= day.goal).length;

  return (
    <>
      <Nav current="drinks" />
      <h1>Drinks</h1>

      <section className="card">
        <DrinkPanel types={active} water={day.water} caffeine={day.caffeine} goal={day.goal} limit={day.limit} />
      </section>

      <section className="card">
        <h2>Today</h2>
        {day.logs.length === 0 ? (
          <p className="meta">Nothing yet. Tap a drink above.</p>
        ) : (
          <ul className="items">
            {day.logs.map((l) => (
              <li key={l.id}>
                <span className="text-xl" aria-hidden>{l.emoji}</span>
                <span className="title grow">
                  {l.name} · {l.ml} ml
                  <br />
                  <span className="meta">{formatTime(l.at)}{l.caffeine_mg ? ` · ${l.caffeine_mg} mg caffeine` : ""}{l.kcal ? ` · ${l.kcal} kcal` : ""}</span>
                </span>
                <form action={deleteLog}>
                  <input type="hidden" name="id" value={l.id} />
                  <button data-variant="ghost" aria-label={`Remove ${l.name}`} className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:text-destructive"><X className="size-4" /></button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <div style={{ marginTop: 10 }}>
          <div className="row-between"><span>Caffeine today</span><span>{day.caffeine} / {day.limit} mg</span></div>
          <Progress value={day.limit ? (day.caffeine / day.limit) * 100 : 0} color={day.caffeine > day.limit ? "#dc2626" : "#b54708"} className="mt-1" />
        </div>
      </section>

      <section className="card">
        <h2>Last 7 days · goal hit {daysHit} of 7</h2>
        <div className="flex h-36 items-end gap-2">
          {day.week.map((w) => (
            <div key={w.day} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-xs tabular-nums text-muted-foreground">{w.water ? (w.water / 1000).toFixed(1) : ""}</span>
              <div className="week-bar w-full rounded-t-md" style={{ height: `${Math.max(3, (w.water / maxWeek) * 100)}px`, background: w.water >= day.goal ? "#12b76a" : "#5ec8ff" }} />
              <span className="text-xs text-muted-foreground">{w.day === today ? "Today" : new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(new Date(`${w.day}T12:00:00Z`))}</span>
            </div>
          ))}
        </div>
        <p className="meta" style={{ marginTop: 6 }}>Litres of water a day. Green means you reached your goal.</p>
      </section>

      <section className="card">
        <h2>My drinks</h2>
        <p className="meta" style={{ whiteSpace: "normal", marginBottom: 8 }}>
          Size is your usual cup or bottle. "Counts as water" is how much of it adds to your water goal. Caffeine and kcal are per usual size (kcal counts in your calorie counter); the starting numbers are typical estimates, change them to match yours.
        </p>
        <div className="grid gap-3">
          {active.map((t) => (
            <div key={t.id} className="flex flex-wrap items-end gap-2">
              <form action={updateType} className="flex flex-1 flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={t.id} />
                <label className="text-xs">Icon<input name="emoji" defaultValue={t.emoji} style={{ width: 52 }} /></label>
                <label className="text-xs" style={{ flex: "2 1 110px" }}>Name<input name="name" defaultValue={t.name} required /></label>
                <label className="text-xs">ml<input name="ml" defaultValue={t.ml} inputMode="numeric" style={{ width: 70 }} /></label>
                <label className="text-xs">Water %<input name="water_pct" defaultValue={t.water_pct} inputMode="numeric" style={{ width: 70 }} /></label>
                <label className="text-xs">Caffeine mg<input name="caffeine_mg" defaultValue={t.caffeine_mg} inputMode="numeric" style={{ width: 80 }} /></label>
                <label className="text-xs">kcal<input name="kcal" defaultValue={t.kcal} inputMode="numeric" style={{ width: 64 }} /></label>
                <label className="text-xs">Order<input name="sort" defaultValue={t.sort} inputMode="numeric" style={{ width: 56 }} /></label>
                <button data-variant="outline" className="h-10 rounded-md border px-3 text-sm">Save</button>
              </form>
              <form action={removeType}>
                <input type="hidden" name="id" value={t.id} />
                <button data-variant="ghost" aria-label={`Remove ${t.name}`} className="flex size-10 items-center justify-center rounded-md text-muted-foreground hover:text-destructive"><X className="size-4" /></button>
              </form>
            </div>
          ))}
        </div>
        <form action={addType} className="flex flex-wrap items-end gap-2" style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
          <label className="text-xs">Icon<input name="emoji" placeholder="🥤" style={{ width: 52 }} /></label>
          <label className="text-xs" style={{ flex: "2 1 110px" }}>New drink<input name="name" placeholder="e.g. Green tea" required /></label>
          <label className="text-xs">ml<input name="ml" placeholder="250" inputMode="numeric" style={{ width: 70 }} /></label>
          <label className="text-xs">Water %<input name="water_pct" placeholder="100" inputMode="numeric" style={{ width: 70 }} /></label>
          <label className="text-xs">Caffeine mg<input name="caffeine_mg" placeholder="0" inputMode="numeric" style={{ width: 80 }} /></label>
          <label className="text-xs">kcal<input name="kcal" placeholder="0" inputMode="numeric" style={{ width: 64 }} /></label>
          <button>Add drink</button>
        </form>
        {hidden.length > 0 && (
          <p className="meta" style={{ marginTop: 10, whiteSpace: "normal" }}>
            Removed:{" "}
            {hidden.map((t) => (
              <form key={t.id} action={restoreType} style={{ display: "inline" }}>
                <input type="hidden" name="id" value={t.id} />
                <button data-variant="link" className="mr-2 underline">{t.emoji} {t.name} (bring back)</button>
              </form>
            ))}
          </p>
        )}
      </section>

      <section className="card">
        <h2>Goals</h2>
        <form action={saveDrinkGoals} className="flex flex-wrap items-end gap-3">
          <label>Water a day (ml)<input name="water_goal_ml" defaultValue={day.goal} inputMode="numeric" style={{ width: 120 }} /></label>
          <label>Caffeine limit (mg)<input name="caffeine_limit_mg" defaultValue={day.limit} inputMode="numeric" style={{ width: 120 }} /></label>
          <button>Save</button>
        </form>
      </section>
    </>
  );
}
