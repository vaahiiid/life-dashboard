import { X } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatTime, londonToday } from "@/lib/dates";
import { loadFoodDay, loadRecentFoods, MEAL_LABEL, MEALS } from "@/lib/food";
import { MacroSummary } from "@/components/food/macros";
import { MealAdd } from "@/components/food/meal-add";
import { FoodPanel } from "@/components/food-panel";
import { deleteFoodLog, saveFoodGoals } from "./actions";
import { Nav } from "../nav";

export default async function FoodPage() {
  const today = londonToday();
  const supabase = await createClient();
  const [recents, day] = await Promise.all([loadRecentFoods(supabase), loadFoodDay(supabase, today)]);
  const max = Math.max(day.goal, ...day.week.map((w) => w.kcal));
  const onTarget = day.week.filter((w) => w.kcal > 0 && w.kcal <= day.goal).length;

  return (
    <>
      <Nav current="food" />
      <h1>Calories</h1>

      <section className="card">
        <FoodPanel recents={recents} kcal={day.kcal} protein={day.protein} goal={day.goal} proteinGoal={day.proteinGoal} />
        {day.drinks > 0 && <p className="meta" style={{ marginTop: 8 }}>Includes {day.drinks} kcal from drinks.</p>}
      </section>

      <section className="card">
        <div className="row-between"><h2>Protein and nutrients today</h2><a href="/insights" className="text-sm underline">Trends</a></div>
        <MacroSummary macros={day.macros} goals={day.goals} />
      </section>

      <section className="card">
        <h2>Today</h2>
        <div className="grid gap-3">
          {MEALS.map((m) => {
            const rows = day.logs.filter((l) => l.meal === m);
            return (
              <div key={m} className="rounded-2xl border p-3">
                <div className="flex items-center gap-2">
                  <strong className="flex-1">{MEAL_LABEL[m]}</strong>
                  {rows.length > 0 && <span className="text-xs text-muted-foreground">{rows.reduce((a, r) => a + r.kcal, 0)} kcal · {Math.round(rows.reduce((a, r) => a + r.protein_g, 0))}g protein</span>}
                  <MealAdd meal={m} recents={recents} />
                </div>
                {rows.length > 0 && (
                  <ul className="mt-2 grid gap-1">
                    {rows.map((l) => (
                      <li key={l.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5">
                        <span className="flex size-9 items-center justify-center rounded-xl bg-muted text-lg" aria-hidden>{l.emoji}</span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">{l.name}</span>
                          <span className="block truncate text-xs text-muted-foreground">{formatTime(l.at)}{l.grams ? ` · ${Number(l.grams)} g` : ""} · {l.kcal} kcal{l.protein_g ? ` · P ${l.protein_g}g` : ""}{l.carbs_g ? ` · C ${l.carbs_g}g` : ""}{l.fat_g ? ` · F ${l.fat_g}g` : ""}</span>
                        </span>
                        <form action={deleteFoodLog}>
                          <input type="hidden" name="id" value={l.id} />
                          <button data-variant="ghost" aria-label={`Remove ${l.name}`} className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:text-destructive"><X className="size-4" /></button>
                        </form>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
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

      <details className="card">
        <summary className="cursor-pointer text-lg font-bold">Goals</summary>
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
      </details>
    </>
  );
}
