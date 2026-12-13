import { createClient } from "@/lib/supabase/server";
import { addDays, londonToday } from "@/lib/dates";
import { all } from "@/lib/stats";
import { e1rm, loadExercises, mondayOf, normaliseTemplate, setVolume, WORKOUT_COLS, wodValue, WOD_TYPES, type Workout } from "@/lib/gym";
import { GymHome, type Pr, type SessionInfo } from "@/components/gym/home";
import { Nav } from "../nav";

export const dynamic = "force-dynamic";

export default async function WorkoutsPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { week: w } = await searchParams;
  const today = londonToday();
  const week = w && /^\d{4}-\d{2}-\d{2}$/.test(w) ? mondayOf(w) : mondayOf(today);
  const db = await createClient();
  const from12 = addDays(mondayOf(today), -7 * 11);
  const yearAgo = addDays(mondayOf(today), -7 * 104);

  const [exercises, { data: wk }, { data: recent }, { count: planCount }, allSets, { data: wods }] = await Promise.all([
    loadExercises(db),
    db.from("workouts").select(WORKOUT_COLS).gte("day", week).lt("day", addDays(week, 7)).order("day").order("created_at"),
    db.from("workouts").select("day").eq("done", true).gte("day", yearAgo < from12 ? yearAgo : from12),
    db.from("workout_plan").select("id", { count: "exact", head: true }),
    all<{ workout_id: string; exercise_id: string; weight_kg: number | null; reps: number | null; warmup: boolean; done: boolean; created_at: string }>((a, b) =>
      db.from("workout_sets").select("workout_id,exercise_id,weight_kg,reps,warmup,done,created_at").eq("done", true).order("created_at").range(a, b),
    ),
    db.from("workouts").select("day,wod_name,wod_type,wod_score,wod_rx").not("wod_name", "is", null).not("wod_score", "is", null).limit(2000),
  ]);

  const weekRows = ((wk ?? []) as unknown as Workout[]).map((x) => ({ ...x, template: normaliseTemplate(x.template) }));

  const sessions: SessionInfo[] = weekRows.map((x) => {
    const s = allSets.filter((r) => r.workout_id === x.id);
    return { ...x, setsDone: s.filter((r) => !r.warmup).length, volume: s.reduce((a, r) => a + setVolume(r), 0), exerciseIds: [...new Set(s.map((r) => r.exercise_id))] };
  });


  // Personal bests: best estimated 1-rep max per exercise (kept forever)
  const best = new Map<string, Pr>();
  for (const r of allSets) {
    if (r.warmup) continue;
    const est = e1rm(Number(r.weight_kg), Number(r.reps));
    if (!est) continue;
    const cur = best.get(r.exercise_id);
    if (!cur || est > cur.e1rm) best.set(r.exercise_id, { exercise_id: r.exercise_id, e1rm: est, weight: Number(r.weight_kg), reps: Number(r.reps), day: r.created_at.slice(0, 10) });
  }
  const prs = [...best.values()].sort((a, b) => b.day.localeCompare(a.day)).slice(0, 8);

  const wodBest = new Map<string, { name: string; score: string; day: string; rx: boolean | null; v: number }>();
  for (const r of wods ?? []) {
    const v = wodValue(r.wod_type, r.wod_score);
    const better = WOD_TYPES.find((t) => t.id === r.wod_type)?.better;
    if (v == null || !better || better === "none") continue;
    const k = String(r.wod_name).toLowerCase();
    const cur = wodBest.get(k);
    if (!cur || (better === "lower" ? v < cur.v : v > cur.v)) wodBest.set(k, { name: r.wod_name!, score: r.wod_score!, day: r.day, rx: r.wod_rx, v });
  }

  // Sessions per week, last 12 weeks, and the streak of weeks with at least one session
  const doneDays = (recent ?? []).map((r) => r.day as string);
  const weeks = Array.from({ length: 12 }, (_, i) => {
    const start = addDays(from12, i * 7);
    return { week: start, done: doneDays.filter((d) => d >= start && d < addDays(start, 7)).length };
  });
  let streak = 0;
  for (let s = mondayOf(today); s >= yearAgo; s = addDays(s, -7)) {
    const has = doneDays.some((d) => d >= s && d < addDays(s, 7));
    if (has) streak++;
    else if (s !== mondayOf(today)) break;
  }

  return (
    <>
      <Nav current="workouts" />
      <h1>Gym</h1>
      <GymHome today={today} week={week} sessions={sessions} exercises={exercises} prs={prs} wods={[...wodBest.values()].map(({ v: _v, ...x }) => x)} weeks={weeks} streak={streak} hasPlan={(planCount ?? 0) > 0} />
    </>
  );
}
