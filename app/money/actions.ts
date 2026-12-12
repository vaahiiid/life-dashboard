"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { addMonths } from "@/lib/dates";
import { date, money, str, uuidOrNull } from "@/lib/form";

const KINDS = ["bill", "income", "expense_total"];
const REPEATS = ["none", "monthly", "yearly"];

function refresh() {
  revalidatePath("/money");
  revalidatePath("/");
}

function fields(fd: FormData) {
  const kind = str(fd, "kind");
  const repeats = str(fd, "repeats");
  return {
    name: str(fd, "name"),
    kind: KINDS.includes(kind) ? kind : "bill",
    amount_gbp: money(fd, "amount_gbp"),
    due_date: date(fd, "due_date"),
    repeats: REPEATS.includes(repeats) ? repeats : "none",
    notes: str(fd, "notes") || null,
    source: str(fd, "source").slice(0, 40) || null,
    goal_id: uuidOrNull(fd, "goal_id"),
  };
}

export async function addMoneyItem(fd: FormData) {
  const f = fields(fd);
  if (!f.name || f.amount_gbp == null) return;
  const supabase = await createClient();
  await supabase.from("money_items").insert(f);
  refresh();
}

export async function updateMoneyItem(fd: FormData) {
  const id = str(fd, "id");
  const f = fields(fd);
  if (!id || !f.name || f.amount_gbp == null) return;
  const supabase = await createClient();
  await supabase.from("money_items").update({ ...f, paid: str(fd, "paid") === "on" }).eq("id", id);
  refresh();
  redirect("/money");
}

/** Marks paid (or received). A repeating item gets its next one added automatically. */
export async function markPaid(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  const { data: item } = await supabase
    .from("money_items")
    .select("name,kind,amount_gbp,due_date,repeats,notes,source,goal_id,paid")
    .eq("id", id)
    .maybeSingle();
  if (!item || item.paid) return;
  await supabase.from("money_items").update({ paid: true }).eq("id", id);
  if (item.due_date && item.repeats !== "none") {
    const next = addMonths(item.due_date, item.repeats === "monthly" ? 1 : 12);
    const { data: exists } = await supabase
      .from("money_items")
      .select("id")
      .eq("name", item.name)
      .eq("due_date", next)
      .limit(1);
    if (!exists?.length) {
      const { paid: _paid, ...rest } = item;
      void _paid;
      await supabase.from("money_items").insert({ ...rest, due_date: next, paid: false });
    }
  }
  refresh();
}

export async function markUnpaid(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("money_items").update({ paid: false }).eq("id", id);
  refresh();
}

export async function deleteMoneyItem(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("money_items").delete().eq("id", id);
  refresh();
  redirect("/money");
}
