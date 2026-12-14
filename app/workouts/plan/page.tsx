import { redirect } from "next/navigation";

export default function OldPlan() {
  redirect("/workouts?tab=plan");
}
