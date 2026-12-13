import { createClient } from "@/lib/supabase/server";
import { loadExercises, normaliseTemplate } from "@/lib/gym";
import { PlanEditor, type PlanItem } from "@/components/gym/plan";
import { Nav } from "../../nav";

export const dynamic = "force-dynamic";

export default async function WeeklyPlanPage() {
  const db = await createClient();
  const [exercises, { data }] = await Promise.all([
    loadExercises(db),
    db.from("workout_plan").select("id,weekday,kind,notes,duration_min,template").order("weekday").order("created_at"),
  ]);
  const plan: PlanItem[] = ((data ?? []) as unknown as PlanItem[]).map((p) => ({ ...p, template: normaliseTemplate(p.template) }));

  return (
    <>
      <Nav current="workouts" />
      <PlanEditor initial={plan} exercises={exercises} />
    </>
  );
}
