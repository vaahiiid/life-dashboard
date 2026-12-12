import { X } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatTime, londonToday } from "@/lib/dates";
import { loadFoodDay, loadFoods, MEAL_LABEL, MEALS, mealNow } from "@/lib/food";
import { FoodPanel } from "@/components/food-panel";
import { deleteFoodLog, quickAdd, removeFood, restoreFood, saveFoodGoals, updateFood } from "./actions";
import { FoodSearch } from "./food-search";
import { Nav } from "../nav";

export default async function FoodPage() {
  const today = londonToday();
  const supabase = await createClient();
  const [foods, day] = await Promise.all([loadFoods(supabase), loadFoodDay(supabase, today)]);
  const active = foods.filter((f) => !f.archived);
  const hidden = foods.filter((f) => f.archived);
  const meal = mealNow();
  const max = Math.max(day.goal, ...day.week.map((w) => w.kcal));
  const onTarget = day.week.filter((w) => w.kcal > 0 && w.kcal <= day.goal).length;

  return (
    <>
      <Nav current="food" />
      <h1>Calories</h1>

      <section className="card">
        <FoodPanel foods={active} kcal={day.kcal} protein={day.protein} goal={day.goal} proteinGoal={day.proteinGoal} />
        {day.drinks > 0 && <p className="meta" style={{ marginTop: 8 }}>Includes {day.drinks} kcal from drinks.</p>}
      </section>

      <section className="card">
        <h2>Add food</h2>
        <FoodSearch meal={meal} />
        <form action={quickAdd} className="flex flex-wrap items-end gap-2" style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
          <label className="text-xs">Icon<input name="emoji" placeholder="🍽️" style={{ width: 52 }} /></label>
          <label className="text-xs" style={{ flex: "2 1 140px" }}>Or type it in<input name="name" placeholder="e.g. Chicken wrap" /></label>
          <label className="text-xs">kcal<input name="kcal" inputMode="numeric" required style={{ width: 76 }} /></label>
          <label className="text-xs">Protein g<input name="protein_g" inputMode="decimal" style={{ width: 76 }} /></label>
          <label className="text-xs">Meal
            <select name="meal" defaultValue={meal}>
              {MEALS.map((m) => <option key={m} value={m}>{MEAL_LABEL[m]}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="save" /> Save to My foods</label>
          <button>Add</button>
        </form>
      </section>

      <section className="card">
        <h2>Today</h2>
        {day.logs.length === 0 && <p className="meta">Nothing logged yet.</p>}
        {MEALS.map((m) => {
          const rows = day.logs.filter((l) => l.meal === m);
          if (!rows.length) return null;
          return (
            <div key={m} style={{ marginBottom: 10 }}>
              <div className="row-between"><strong>{MEAL_LABEL[m]}</strong><span className="meta">{rows.reduce((a, r) => a + r.kcal, 0)} kcal</span></div>
              <ul className="items">
                {rows.map((l) => (
                  <li key={l.id}>
                    <span className="text-xl" aria-hidden>{l.emoji}</span>
                    <span className="title grow">{l.name}<br /><span className="meta">{formatTime(l.at)} · {l.kcal} kcal{Number(l.protein_g) ? ` · ${Number(l.protein_g)} g protein` : ""}</span></span>
                    <form action={deleteFoodLog}>
                      <input type="hidden" name="id" value={l.id} />
                      <button data-variant="ghost" aria-label={`Remove ${l.name}`} className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:text-destructive"><X className="size-4" /></button>
                    </form>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>

      <section className="card">
        <h2>Last 7 days · on target {onTarget} of 7</h2>
        <div className="flex h-40 items-end gap-2">
          {day.week.map((w) => (
            <div key={w.day} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-xs tabular-nums text-muted-foreground">{w.kcal || ""}</span>
              <div className="week-bar w-full rounded-t-md" style={{ height: `${Math.max(3, (w.kcal / max) * 110)}px`, background: w.kcal > day.goal ? "#f79009" : "#12b76a" }} />
              <span className="text-xs text-muted-foreground">{w.day === today ? "Today" : new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(new Date(`${w.day}T12:00:00Z`))}</span>
              <span className="text-xs" title={w.gym ? "Gym done" : undefined}>{w.gym ? "💪" : " "}</span>
            </div>
          ))}
        </div>
        <p className="meta" style={{ marginTop: 6, whiteSpace: "normal" }}>Green is within your goal, amber is over. 💪 marks days you ticked a gym session.</p>
      </section>

      <section className="card">
        <h2>My foods</h2>
        {active.length === 0 && <p className="meta" style={{ whiteSpace: "normal" }}>Tick "Save to My foods" when you add something you eat often.</p>}
        <div className="grid gap-3">
          {active.map((f) => (
            <div key={f.id} className="flex flex-wrap items-end gap-2">
              <form action={updateFood} className="flex flex-1 flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={f.id} />
                <label className="text-xs">Icon<input name="emoji" defaultValue={f.emoji} style={{ width: 52 }} /></label>
                <label className="text-xs" style={{ flex: "2 1 120px" }}>Name<input name="name" defaultValue={f.name} required /></label>
                <label className="text-xs">Portion<input name="portion" defaultValue={f.portion ?? ""} placeholder="1 bowl" style={{ width: 90 }} /></label>
                <label className="text-xs">kcal<input name="kcal" defaultValue={f.kcal} inputMode="numeric" style={{ width: 70 }} /></label>
                <label className="text-xs">Protein g<input name="protein_g" defaultValue={Number(f.protein_g)} inputMode="decimal" style={{ width: 70 }} /></label>
                <label className="text-xs">Order<input name="sort" defaultValue={f.sort} inputMode="numeric" style={{ width: 56 }} /></label>
                <button data-variant="outline" className="h-10 rounded-md border px-3 text-sm">Save</button>
              </form>
              <form action={removeFood}>
                <input type="hidden" name="id" value={f.id} />
                <button data-variant="ghost" aria-label={`Remove ${f.name}`} className="flex size-10 items-center justify-center rounded-md text-muted-foreground hover:text-destructive"><X className="size-4" /></button>
              </form>
            </div>
          ))}
        </div>
        {hidden.length > 0 && (
          <p className="meta" style={{ marginTop: 10, whiteSpace: "normal" }}>
            Removed:{" "}
            {hidden.map((f) => (
              <form key={f.id} action={restoreFood} style={{ display: "inline" }}>
                <input type="hidden" name="id" value={f.id} />
                <button data-variant="link" className="mr-2 underline">{f.emoji} {f.name} (bring back)</button>
              </form>
            ))}
          </p>
        )}
      </section>

      <section className="card">
        <h2>Goals</h2>
        <form action={saveFoodGoals} className="flex flex-wrap items-end gap-3">
          <label>Calories a day<input name="calorie_goal" defaultValue={day.goal} inputMode="numeric" style={{ width: 120 }} /></label>
          <label>Protein a day (g, 0 = none)<input name="protein_goal_g" defaultValue={day.proteinGoal} inputMode="numeric" style={{ width: 120 }} /></label>
          <button>Save</button>
        </form>
      </section>
    </>
  );
}
