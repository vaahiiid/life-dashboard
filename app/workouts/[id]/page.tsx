import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Old session pages now open the day on the Gym page.
export default async function OldSession({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await createClient();
  const { data } = /^[0-9a-f-]{36}$/i.test(id) ? await db.from("workouts").select("day").eq("id", id).maybeSingle() : { data: null };
  redirect(data?.day ? `/workouts?d=${data.day}` : "/workouts");
}
