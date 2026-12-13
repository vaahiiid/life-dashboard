import { createClient } from "@/lib/supabase/server";
import { londonToday } from "@/lib/dates";
import { all } from "@/lib/stats";
import { HABIT_COLS, type Check, type CheckMap, type Habit } from "@/lib/habits";
import { HabitBoard } from "@/components/habits/board";
import { Nav } from "../nav";

export const dynamic = "force-dynamic";

export default async function HabitsPage({ searchParams }: { searchParams: Promise<{ open?: string }> }) {
  const { open } = await searchParams;
  const today = londonToday();
  const db = await createClient();
  const [{ data }, rows] = await Promise.all([
    db.from("habits").select(HABIT_COLS).order("sort").order("created_at"),
    // every check ever: history is kept forever and shown in each habit's calendar
    all<{ habit_id: string; day: string } & Check>((a, b) => db.from("habit_checks").select("habit_id,day,status,count,note").order("day").range(a, b)),
  ]);
  const habits = ((data ?? []) as unknown as Habit[]).map((h) => ({ ...h, target: Number(h.target) || 1 }));
  const checks: CheckMap = {};
  for (const r of rows) (checks[r.habit_id] ??= {})[r.day] = { status: r.status, count: r.count == null ? null : Number(r.count), note: r.note };

  return (
    <>
      <Nav current="habits" />
      <HabitBoard today={today} initialHabits={habits} initialChecks={checks} openId={open} />
    </>
  );
}
