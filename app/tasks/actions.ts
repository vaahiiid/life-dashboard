"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isArea } from "@/lib/areas";
import { londonLocalToIso } from "@/lib/dates";
import { CATEGORY_COLOURS } from "@/lib/tasks";

function refresh() {
  revalidatePath("/tasks");
  revalidatePath("/");
}

const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const uuidOrNull = (v: unknown) => (typeof v === "string" && UUID.test(v) ? v : null);

async function areaFor(db: Awaited<ReturnType<typeof createClient>>, categoryId: string | null) {
  if (!categoryId) return "personal";
  const { data } = await db.from("task_categories").select("area").eq("id", categoryId).maybeSingle();
  return data?.area && isArea(data.area) ? data.area : "personal";
}

export type NewTask = { title: string; due: string | null; someday: boolean; priority: number; categoryId: string | null };

export async function createTask(t: NewTask) {
  const title = String(t.title ?? "").trim().slice(0, 200);
  if (!title) return null;
  const db = await createClient();
  const categoryId = uuidOrNull(t.categoryId);
  const { data } = await db
    .from("tasks")
    .insert({
      title,
      due_date: !t.someday && typeof t.due === "string" && DATE.test(t.due) ? t.due : null,
      someday: !!t.someday,
      priority: [1, 2, 3].includes(t.priority) ? t.priority : 2,
      category_id: categoryId,
      area: await areaFor(db, categoryId),
    })
    .select("id")
    .single();
  refresh();
  return data?.id ?? null;
}

export async function setDone(id: string, done: boolean) {
  if (!UUID.test(id)) return;
  const db = await createClient();
  await db.from("tasks").update(done ? { status: "done", done_at: new Date().toISOString() } : { status: "todo", done_at: null }).eq("id", id);
  refresh();
}

export type TaskPatch = Partial<{ title: string; notes: string | null; priority: number; due: string | null; someday: boolean; categoryId: string | null; remindAt: string | null; goalId: string | null }>;

export async function patchTask(id: string, p: TaskPatch) {
  if (!UUID.test(id)) return;
  const db = await createClient();
  const row: Record<string, unknown> = {};
  if (p.title !== undefined) {
    const title = String(p.title).trim().slice(0, 200);
    if (title) row.title = title;
  }
  if (p.notes !== undefined) row.notes = p.notes ? String(p.notes).slice(0, 4000) : null;
  if (p.priority !== undefined && [1, 2, 3].includes(p.priority)) row.priority = p.priority;
  if (p.due !== undefined) {
    row.due_date = typeof p.due === "string" && DATE.test(p.due) ? p.due : null;
    if (row.due_date) row.someday = false;
  }
  if (p.someday !== undefined) {
    row.someday = !!p.someday;
    if (p.someday) row.due_date = null;
  }
  if (p.categoryId !== undefined) {
    row.category_id = uuidOrNull(p.categoryId);
    row.area = await areaFor(db, row.category_id as string | null);
  }
  if (p.remindAt !== undefined) row.remind_at = p.remindAt ? londonLocalToIso(p.remindAt) : null;
  if (p.goalId !== undefined) row.goal_id = uuidOrNull(p.goalId);
  if (Object.keys(row).length) await db.from("tasks").update(row).eq("id", id);
  refresh();
}

export async function removeTask(id: string) {
  if (!UUID.test(id)) return;
  const db = await createClient();
  await db.from("tasks").delete().eq("id", id);
  refresh();
}

export type CategoryInput = { id?: string; name: string; emoji: string; color: string; area: string; sort?: number; archived?: boolean };

export async function saveCategory(c: CategoryInput) {
  const name = String(c.name ?? "").trim().slice(0, 40);
  if (!name) return null;
  const row = {
    name,
    emoji: String(c.emoji || "📁").slice(0, 8),
    color: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : CATEGORY_COLOURS[0],
    area: isArea(c.area) ? c.area : "personal",
    ...(typeof c.sort === "number" ? { sort: Math.max(0, Math.min(999, Math.round(c.sort))) } : {}),
    ...(typeof c.archived === "boolean" ? { archived: c.archived } : {}),
  };
  const db = await createClient();
  let id = uuidOrNull(c.id);
  if (id) {
    await db.from("task_categories").update(row).eq("id", id);
    // keep the life area of its tasks in step
    await db.from("tasks").update({ area: row.area }).eq("category_id", id);
  } else {
    const { data } = await db.from("task_categories").insert({ ...row, sort: row.sort ?? 100 }).select("id").single();
    id = data?.id ?? null;
  }
  refresh();
  return id;
}
