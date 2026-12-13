import { createClient } from "@/lib/supabase/server";
import { all } from "@/lib/stats";
import { e1rm, loadExercises } from "@/lib/gym";
import { ExerciseLibrary, type ExStat } from "@/components/gym/exercises";
import { Nav } from "../../nav";

export const dynamic = "force-dynamic";

export default async function ExercisesPage() {
  const db = await createClient();
  const [exercises, sets] = await Promise.all([
    loadExercises(db),
    all<{ workout_id: string; exercise_id: string; weight_kg: number | null; reps: number | null; warmup: boolean; created_at: string }>((a, b) =>
      db.from("workout_sets").select("workout_id,exercise_id,weight_kg,reps,warmup,created_at").eq("done", true).order("created_at").range(a, b),
    ),
  ]);

  const stats: Record<string, ExStat> = {};
  const seen = new Map<string, Set<string>>();
  for (const s of sets) {
    const st = (stats[s.exercise_id] ??= { last: null, best: null, sessions: 0 });
    const w = seen.get(s.exercise_id) ?? new Set<string>();
    w.add(s.workout_id);
    seen.set(s.exercise_id, w);
    st.sessions = w.size;
    if (!st.last || s.created_at > st.last) st.last = s.created_at;
    if (!s.warmup) {
      const v = e1rm(s.weight_kg, s.reps);
      if (v && (!st.best || v > st.best)) st.best = Math.round(v * 10) / 10;
    }
  }

  return (
    <>
      <Nav current="workouts" />
      <ExerciseLibrary initial={exercises} stats={stats} />
    </>
  );
}
