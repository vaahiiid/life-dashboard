import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { all } from "@/lib/stats";
import { e1rm, loadExercises, normaliseTemplate, SET_COLS, WORKOUT_COLS, wodValue, WOD_TYPES, type SetRow, type Workout } from "@/lib/gym";
import { SessionLogger } from "@/components/gym/session";
import { Nav } from "../../nav";

export const dynamic = "force-dynamic";

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await createClient();
  const [{ data: w }, { data: sets }, exercises] = await Promise.all([
    db.from("workouts").select(WORKOUT_COLS).eq("id", id).maybeSingle(),
    db.from("workout_sets").select(SET_COLS).eq("workout_id", id).order("position").order("set_no"),
    loadExercises(db),
  ]);
  if (!w) notFound();
  const workout = { ...(w as unknown as Workout), template: normaliseTemplate((w as { template: unknown }).template) };

  // Previous sets and best estimated 1RM, per exercise used here or planned
  const ids = [...new Set([...(sets ?? []).map((s) => s.exercise_id), ...workout.template.map((t) => t.exercise_id)])];
  const previous: Record<string, { set_no: number; weight_kg: number | null; reps: number | null; seconds: number | null; distance_m: number | null }[]> = {};
  const bests: Record<string, number> = {};
  if (ids.length) {
    const history = await all<{ workout_id: string; exercise_id: string; set_no: number; weight_kg: number | null; reps: number | null; seconds: number | null; distance_m: number | null; warmup: boolean; created_at: string }>((a, b) =>
      db.from("workout_sets").select("workout_id,exercise_id,set_no,weight_kg,reps,seconds,distance_m,warmup,created_at").in("exercise_id", ids).eq("done", true).neq("workout_id", id).order("created_at", { ascending: false }).range(a, b),
    );
    for (const ex of ids) {
      const rows = history.filter((r) => r.exercise_id === ex);
      const last = rows[0]?.workout_id;
      previous[ex] = rows.filter((r) => r.workout_id === last).sort((x, y) => x.set_no - y.set_no);
      const best = Math.max(0, ...rows.filter((r) => !r.warmup).map((r) => e1rm(Number(r.weight_kg), Number(r.reps)) ?? 0));
      if (best) bests[ex] = best;
    }
  }

  // Best WOD scores by name (from other sessions)
  const { data: wods } = await db.from("workouts").select("day,wod_name,wod_type,wod_score").not("wod_name", "is", null).not("wod_score", "is", null).neq("id", id).limit(1000);
  const wodBests: Record<string, { score: string; day: string; value: number }> = {};
  for (const r of wods ?? []) {
    const v = wodValue(r.wod_type, r.wod_score);
    const better = WOD_TYPES.find((t) => t.id === r.wod_type)?.better;
    if (v == null || !better || better === "none") continue;
    const k = String(r.wod_name).toLowerCase();
    const cur = wodBests[k];
    if (!cur || (better === "lower" ? v < cur.value : v > cur.value)) wodBests[k] = { score: r.wod_score!, day: r.day, value: v };
  }

  return (
    <>
      <Nav current="workouts" />
      <SessionLogger key={id} workout={workout} initialSets={(sets ?? []) as SetRow[]} exercises={exercises} previous={previous} bests={bests} wodBests={wodBests} />
    </>
  );
}
