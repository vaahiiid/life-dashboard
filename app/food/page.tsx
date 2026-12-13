import { X } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatTime, londonToday } from "@/lib/dates";
import { loadFoodDay, loadFoods, MEAL_LABEL, MEALS, mealNow, NUTRIENTS } from "@/lib/food";
import { MacroSummary } from "@/components/food/macros";
import { FoodPanel } from "@/components/food-panel";
import { deleteFoodLog, removeFood, restoreFood, saveFoodGoals, updateFood } from "./actions";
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
      </section>

      <section className="card">
        <div className="row-between"><h2>Protein and nutrients today</h2><a href="/insights" className="text-sm underline">Trends</a></div>
        <MacroSummary macros={day.macros} goals={day.goals} />
      </section>

      <section className="card">
        <h2>Today</h2>
        {day.logs.length === 0 && <p className="meta">Nothing logged yet.</p>}
        {MEALS.map((m) => {
          const rows = day.logs.filter((l) => l.meal === m);
          if (!rows.length) return null;
          return (
            <div key={m} style={{ marginBottom: 10 }}>
              <div className="row-between"><strong>{MEAL_LABEL[m]}</strong><span className="meta">{rows.reduce((a, r) => a + r.kcal, 0)} kcal · {Math.round(rows.reduce((a, r) => a + r.protein_g, 0))}g protein</span></div>
              <ul className="items">
                {rows.map((l) => (
                  <li key={l.id}>
                    <span className="text-xl" aria-hidden>{l.emoji}</span>
                    <span className="title grow">{l.name}<br /><span className="meta">{formatTime(l.at)}{l.grams ? ` · ${Number(l.grams)} g` : ""} · {l.kcal} kcal{l.protein_g ? ` · P ${l.protein_g}g` : ""}{l.carbs_g ? ` · C ${l.carbs_g}g` : ""}{l.fat_g ? ` · F ${l.fat_g}g` : ""}</span></span>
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
                <label className="text-xs">Order<input name="sort" defaultValue={f.sort} inputMode="numeric" style={{ width: 56 }} /></label>
                <details className="w-full text-xs">
                  <summary className="cursor-pointer text-muted-foreground">Nutrition per portion: P {f.protein_g}g · C {f.carbs_g}g · F {f.fat_g}g{f.barcode ? ` · barcode ${f.barcode}` : ""}</summary>
                  <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-7">
                    {NUTRIENTS.map((n) => (
                      <label key={n.key} className="text-xs">{n.short} g<input name={n.key} defaultValue={f[n.key]} inputMode="decimal" className="w-full" /></label>
                    ))}
                  </div>
                </details>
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
          <label>Protein a day (g)<input name="protein_goal_g" defaultValue={day.goals.protein} inputMode="numeric" style={{ width: 110 }} /></label>
          <label>Carbs a day (g)<input name="carbs_goal_g" defaultValue={day.goals.carbs} inputMode="numeric" style={{ width: 110 }} /></label>
          <label>Fat a day (g)<input name="fat_goal_g" defaultValue={day.goals.fat} inputMode="numeric" style={{ width: 110 }} /></label>
          <label>Fibre a day (g)<input name="fibre_goal_g" defaultValue={day.goals.fibre} inputMode="numeric" style={{ width: 110 }} /></label>
          <label>Sugar limit (g)<input name="sugar_limit_g" defaultValue={day.goals.sugar} inputMode="numeric" style={{ width: 110 }} /></label>
          <label>Salt limit (g)<input name="salt_limit_g" defaultValue={day.goals.salt} inputMode="decimal" style={{ width: 110 }} /></label>
          <button>Save</button>
        </form>
        <p className="meta" style={{ marginTop: 8, whiteSpace: "normal" }}>0 means no goal; the rings then compare with the UK reference intake (protein 50g, carbs 260g, fat 70g, sugar 90g). NHS advice: fibre 30g a day, salt no more than 6g. For muscle, many gym-goers aim for about 1.6g protein per kg of body weight.</p>
      </section>
    </>
  );
}
