import Link from "next/link";
import { History, X } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatTime, londonToday } from "@/lib/dates";
import { DRINK_LIBRARY, loadDrinkDay, loadDrinkSizes, loadDrinkTypes, loadRecentDrinks } from "@/lib/drinks";
import { DrinkTracker } from "@/components/drinks/tracker";
import { Vessel } from "@/components/drinks/vessels";
import { drinkColor, vesselKind } from "@/lib/drink-visuals";
import { Progress } from "@/components/ui/progress";
import { addFromLibrary, addSize, addType, deleteLog, removeSize, removeType, restoreSize, restoreType, saveDrinkGoals, updateSize, updateType } from "./actions";
import { Nav } from "../nav";

export default async function DrinksPage() {
  const today = londonToday();
  const supabase = await createClient();
  const [types, day, sizes, recent] = await Promise.all([loadDrinkTypes(supabase), loadDrinkDay(supabase, today), loadDrinkSizes(supabase), loadRecentDrinks(supabase, today)]);
  const activeSizes = sizes.filter((z) => !z.archived);
  const hiddenSizes = sizes.filter((z) => z.archived);
  const mine = new Set(types.filter((t) => !t.archived).map((t) => t.name.toLowerCase()));
  const library = DRINK_LIBRARY.filter((d) => !mine.has(d.name.toLowerCase()));
  const active = types.filter((t) => !t.archived);
  const hidden = types.filter((t) => t.archived);
  const maxWeek = Math.max(day.goal, ...day.week.map((w) => w.water));
  const daysHit = day.week.filter((w) => w.water >= day.goal).length;

  return (
    <>
      <Nav current="drinks" />
      <div className="row-between" style={{ alignItems: "baseline" }}>
        <h1>Drinks</h1>
        <Link href="/drinks/history" className="inline-flex items-center gap-1 font-medium"><History className="size-4" /> History</Link>
      </div>

      <section className="card overflow-hidden" style={{ background: "radial-gradient(120% 80% at 0% 0%, color-mix(in srgb, #38bdf8 10%, var(--card)), var(--card) 60%)" }}>
        <DrinkTracker types={active} sizes={activeSizes} recent={recent} water={day.water} caffeine={day.caffeine} kcal={day.kcal} goal={day.goal} limit={day.limit} />
      </section>

      <section className="card">
        <h2>Today</h2>
        {day.logs.length === 0 ? (
          <p className="meta">Nothing yet. Tap a drink above.</p>
        ) : (
          <ul className="items">
            {day.logs.map((l) => (
              <li key={l.id}>
                <span className="flex h-10 w-9 items-end justify-center" aria-hidden>
                  <Vessel kind={vesselKind("", l.ml)} color={drinkColor(l.name)} size={36} animate={false} />
                </span>
                <span className="title grow">
                  {l.emoji} {l.name} · {l.ml >= 1000 ? `${Number((l.ml / 1000).toFixed(2))} L` : `${l.ml} ml`}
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
        <h2>My cups and bottles</h2>
        <p className="meta" style={{ whiteSpace: "normal", marginBottom: 8 }}>Change the names and sizes to match yours. Type an amount in ml or litres.</p>
        <div className="grid gap-3">
          {activeSizes.map((z) => (
            <div key={z.id} className="flex flex-wrap items-end gap-2">
              <form action={updateSize} className="flex flex-1 flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={z.id} />
                <label className="text-xs">Icon<input name="emoji" defaultValue={z.emoji} style={{ width: 52 }} /></label>
                <label className="text-xs" style={{ flex: "2 1 120px" }}>Name<input name="name" defaultValue={z.name} /></label>
                <label className="text-xs">Amount<input name="amount" defaultValue={z.ml} inputMode="decimal" style={{ width: 80 }} /></label>
                <label className="text-xs">Unit<select name="unit" defaultValue="ml" style={{ width: 80 }}><option value="ml">ml</option><option value="l">litres</option></select></label>
                <label className="text-xs">Order<input name="sort" defaultValue={z.sort} inputMode="numeric" style={{ width: 56 }} /></label>
                <button data-variant="outline" className="h-10 rounded-md border px-3 text-sm">Save</button>
              </form>
              <form action={removeSize}>
                <input type="hidden" name="id" value={z.id} />
                <button data-variant="ghost" aria-label={`Remove ${z.name}`} className="flex size-10 items-center justify-center rounded-md text-muted-foreground hover:text-destructive"><X className="size-4" /></button>
              </form>
            </div>
          ))}
        </div>
        <form action={addSize} className="flex flex-wrap items-end gap-2" style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
          <label className="text-xs">Icon<input name="emoji" placeholder="🥤" style={{ width: 52 }} /></label>
          <label className="text-xs" style={{ flex: "2 1 120px" }}>New cup or bottle<input name="name" placeholder="e.g. Gym bottle" /></label>
          <label className="text-xs">Amount<input name="amount" required inputMode="decimal" placeholder="750" style={{ width: 80 }} /></label>
          <label className="text-xs">Unit<select name="unit" defaultValue="ml" style={{ width: 80 }}><option value="ml">ml</option><option value="l">litres</option></select></label>
          <button>Add</button>
        </form>
        {hiddenSizes.length > 0 && (
          <p className="meta" style={{ marginTop: 10, whiteSpace: "normal" }}>
            Removed:{" "}
            {hiddenSizes.map((z) => (
              <form key={z.id} action={restoreSize} style={{ display: "inline" }}>
                <input type="hidden" name="id" value={z.id} />
                <button data-variant="link" className="mr-2 underline">{z.emoji} {z.name} {z.ml} ml (bring back)</button>
              </form>
            ))}
          </p>
        )}
      </section>

      <section className="card">
        <h2>My drinks</h2>
        <p className="meta" style={{ whiteSpace: "normal", marginBottom: 8 }}>
          Usual size is what &quot;Usual size&quot; logs. Caffeine and kcal are per 100 ml, so any cup or bottle is worked out for you.
          &quot;Counts as water&quot; is how much adds to your water goal. Tick &quot;Has decaf&quot; to let the Decaf switch apply.
        </p>
        <div className="grid gap-3">
          {active.map((t) => (
            <div key={t.id} className="flex flex-wrap items-end gap-2">
              <form action={updateType} className="flex flex-1 flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={t.id} />
                <label className="text-xs">Icon<input name="emoji" defaultValue={t.emoji} style={{ width: 52 }} /></label>
                <label className="text-xs" style={{ flex: "2 1 110px" }}>Name<input name="name" defaultValue={t.name} required /></label>
                <label className="text-xs">Usual ml<input name="ml" defaultValue={t.ml} inputMode="numeric" style={{ width: 70 }} /></label>
                <label className="text-xs">Water %<input name="water_pct" defaultValue={t.water_pct} inputMode="numeric" style={{ width: 64 }} /></label>
                <label className="text-xs">Caffeine mg /100 ml<input name="caffeine_per_100ml" defaultValue={Number(t.caffeine_per_100ml)} inputMode="decimal" style={{ width: 90 }} /></label>
                <label className="text-xs">kcal /100 ml<input name="kcal_per_100ml" defaultValue={Number(t.kcal_per_100ml)} inputMode="decimal" style={{ width: 80 }} /></label>
                <label className="text-xs" style={{ flexDirection: "row", alignItems: "center", gap: 6, display: "flex", height: 40 }}><input type="checkbox" name="decaf_option" defaultChecked={t.decaf_option} /> Has decaf</label>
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
          <label className="text-xs" style={{ flex: "2 1 110px" }}>New drink<input name="name" placeholder="e.g. Chai latte" required /></label>
          <label className="text-xs">Usual ml<input name="ml" placeholder="250" inputMode="numeric" style={{ width: 70 }} /></label>
          <label className="text-xs">Water %<input name="water_pct" placeholder="100" inputMode="numeric" style={{ width: 64 }} /></label>
          <label className="text-xs">Caffeine mg /100 ml<input name="caffeine_per_100ml" placeholder="0" inputMode="decimal" style={{ width: 90 }} /></label>
          <label className="text-xs">kcal /100 ml<input name="kcal_per_100ml" placeholder="0" inputMode="decimal" style={{ width: 80 }} /></label>
          <label className="text-xs" style={{ flexDirection: "row", alignItems: "center", gap: 6, display: "flex", height: 40 }}><input type="checkbox" name="decaf_option" /> Has decaf</label>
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

      {library.length > 0 && (
        <section className="card">
          <h2>Add from the caffeine guide</h2>
          <ul className="items">
            {library.map((d) => (
              <li key={d.name}>
                <span className="text-xl" aria-hidden>{d.emoji}</span>
                <span className="title grow">
                  {d.name}
                  <br />
                  <span className="meta" style={{ whiteSpace: "normal" }}>
                    {d.caffeine_per_100ml ? `${d.caffeine_per_100ml} mg caffeine per 100 ml` : "No caffeine"}
                    {d.decaf_option ? ` · decaf ${d.decaf_per_100ml} mg` : ""}
                    {d.note ? ` · ${d.note}` : ""}
                  </span>
                </span>
                <form action={addFromLibrary}>
                  <input type="hidden" name="name" value={d.name} />
                  <button className="chip">Add</button>
                </form>
              </li>
            ))}
          </ul>
          <p className="meta" style={{ marginTop: 8, whiteSpace: "normal" }}>
            Figures are averages from the European Food Safety Authority (2015). Coffee-shop drinks are worked out from 2 espresso shots, but real cups vary a lot between shops and baristas, so change the number if you know yours.
          </p>
        </section>
      )}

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
