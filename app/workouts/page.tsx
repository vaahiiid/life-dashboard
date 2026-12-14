import { createClient } from "@/lib/supabase/server";
import { addDays, londonToday } from "@/lib/dates";
import { all } from "@/lib/stats";
import { loadExercises, mondayOf } from "@/lib/gym";
import { SCORE_COLS, weekdayOf, type PlanDay, type Score } from "@/lib/gym-scores";
import { GymApp } from "@/components/gym/app";
import { Nav } from "../nav";

export const dynamic = "force-dynamic";

export default async function WorkoutsPage({ searchParams }: { searchParams: Promise<{ d?: string; tab?: string; open?: string }> }) {
  const { d, tab, open } = await searchParams;
  const today = londonToday();
  const day = d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : today;
  const db = await createClient();

  const [exercises, scores, { data: plan }, { data: weekRows }] = await Promise.all([
    loadExercises(db),
    all<Score>((a, b) => db.from("gym_scores").select(SCORE_COLS).order("day").order("created_at").range(a, b)),
    db.from("workout_plan").select("id,weekday,kind,notes").order("weekday").order("created_at"),
    db.from("workouts").select("day").gte("day", today).lt("day", addDays(mondayOf(today), 7)),
  ]);

  // Put the rest of this week's planned days on Today, Calendar and the emails (once per day).
  const have = new Set((weekRows ?? []).map((r) => r.day as string));
  const missing = [];
  for (let x = today; x < addDays(mondayOf(today), 7); x = addDays(x, 1)) {
    const p = (plan ?? []).find((r) => r.weekday === weekdayOf(x));
    if (p && !have.has(x)) missing.push({ day: x, kind: p.kind, notes: String(p.notes ?? "").split("\n")[0].slice(0, 80) || null });
  }
  if (missing.length) await db.from("workouts").insert(missing);

  return (
    <>
      <Nav current="workouts" />
      <h1>Gym</h1>
      <GymApp
        today={today}
        initialDay={day}
        initialTab={tab === "plan" ? "plan" : tab === "progress" ? "progress" : "today"}
        openMovement={open ?? null}
        exercises={exercises}
        scores={scores.map((s) => ({ ...s, value: Number(s.value) }))}
        plan={(plan ?? []) as PlanDay[]}
      />
    </>
  );
}
