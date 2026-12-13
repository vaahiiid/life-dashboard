import { createClient } from "@/lib/supabase/server";
import { londonToday } from "@/lib/dates";
import { loadCategories, loadTasks } from "@/lib/tasks";
import { TaskBoard } from "@/components/tasks/board";
import { Nav } from "../nav";

export const dynamic = "force-dynamic";

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ open?: string }> }) {
  const { open } = await searchParams;
  const supabase = await createClient();
  const today = londonToday();
  const categories = await loadCategories(supabase);
  const [tasks, { data: goals }] = await Promise.all([
    loadTasks(supabase, today),
    supabase.from("goals").select("id,title").is("done_at", null).order("created_at"),
  ]);
  return (
    <>
      <Nav current="tasks" />
      <h1>Tasks</h1>
      <TaskBoard initialTasks={tasks} initialCategories={categories} goals={goals ?? []} today={today} initialOpen={open ?? null} />
    </>
  );
}
