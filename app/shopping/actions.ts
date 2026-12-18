"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { date, money, str } from "@/lib/form";
import { londonToday } from "@/lib/dates";
import { CATEGORIES } from "@/lib/shopping";

function refresh(id?: string) {
  revalidatePath("/shopping");
  revalidatePath("/shopping/compare");
  revalidatePath("/money");
  if (id) revalidatePath(`/shopping/${id}`);
}

function category(fd: FormData) {
  const c = str(fd, "category");
  return c ? c.slice(0, 40) : CATEGORIES[0];
}

function qty(fd: FormData) {
  const n = Number(str(fd, "qty"));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 1000) / 1000 : 1;
}

export async function addTrip(fd: FormData) {
  const shop = str(fd, "shop");
  if (!shop) return;
  const supabase = await createClient();
  const { data } = await supabase
    .from("shopping_trips")
    .insert({ shop, day: date(fd, "day") ?? londonToday(), receipt_total: money(fd, "receipt_total") })
    .select("id")
    .single();
  refresh();
  if (data) redirect(`/shopping/${data.id}`);
}

export async function updateTrip(fd: FormData) {
  const id = str(fd, "id");
  const shop = str(fd, "shop");
  if (!id || !shop) return;
  const supabase = await createClient();
  await supabase
    .from("shopping_trips")
    .update({ shop, day: date(fd, "day") ?? londonToday(), receipt_total: money(fd, "receipt_total"), notes: str(fd, "notes") || null })
    .eq("id", id);
  refresh(id);
}

export async function deleteTrip(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("shopping_trips").delete().eq("id", id);
  refresh();
  redirect("/shopping");
}

export async function addItem(fd: FormData) {
  const trip = str(fd, "trip_id");
  const name = str(fd, "name");
  if (!trip || !name) return;
  const supabase = await createClient();
  await supabase.from("shopping_items").insert({ trip_id: trip, name, category: category(fd), qty: qty(fd), price: money(fd, "price") ?? 0 });
  refresh(trip);
}

export async function updateItem(fd: FormData) {
  const id = str(fd, "id");
  const trip = str(fd, "trip_id");
  const name = str(fd, "name");
  if (!id || !name) return;
  const supabase = await createClient();
  await supabase.from("shopping_items").update({ name, category: category(fd), qty: qty(fd), price: money(fd, "price") ?? 0 }).eq("id", id);
  refresh(trip);
}

export async function deleteItem(fd: FormData) {
  const id = str(fd, "id");
  const trip = str(fd, "trip_id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("shopping_items").delete().eq("id", id);
  refresh(trip);
}

/* ---------- Shopping list (to buy) and weekly budget ---------- */

export type ListItem = { id: string; name: string; category: string; qty: string | null; done: boolean };

export async function addListItems(entries: { name: string; category: string; qty?: string | null }[]) {
  const rows = entries
    .map((e) => ({ name: e.name.trim().slice(0, 120), category: (e.category || CATEGORIES[0]).slice(0, 40), qty: e.qty?.trim().slice(0, 30) || null }))
    .filter((e) => e.name);
  if (!rows.length) return { items: [] as ListItem[] };
  const supabase = await createClient();
  const { data, error } = await supabase.from("shopping_list").insert(rows).select("id,name,category,qty,done");
  if (error) return { error: "Could not add that. Please try again.", items: [] as ListItem[] };
  revalidatePath("/shopping");
  return { items: (data ?? []) as ListItem[] };
}

export async function setListDone(ids: string[], done: boolean) {
  if (!ids.length) return;
  const supabase = await createClient();
  await supabase.from("shopping_list").update({ done, done_at: done ? new Date().toISOString() : null }).in("id", ids);
  revalidatePath("/shopping");
}

export async function updateListItem(id: string, change: { name: string; category: string; qty: string | null }) {
  const name = change.name.trim().slice(0, 120);
  if (!id || !name) return;
  const supabase = await createClient();
  await supabase.from("shopping_list").update({ name, category: change.category.slice(0, 40), qty: change.qty?.trim().slice(0, 30) || null }).eq("id", id);
  revalidatePath("/shopping");
}

/** Takes items off the list. They are only hidden (cleared_at), never deleted. */
export async function clearListItems(ids: string[]) {
  if (!ids.length) return;
  const supabase = await createClient();
  await supabase.from("shopping_list").update({ cleared_at: new Date().toISOString() }).in("id", ids);
  revalidatePath("/shopping");
}

export async function setGroceryBudget(amount: number | null) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const uid = auth?.claims?.sub;
  if (!uid) return;
  const v = amount != null && Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : null;
  await supabase.from("profiles").update({ grocery_budget: v }).eq("id", uid);
  revalidatePath("/shopping");
}

export type SavedTripItem = { id: string; name: string; category: string; qty: number; price: number; discount: number; discount_label: string | null; kind: string };

/** Item edits from the trip screen's sheet, without a form post. price = paid for the line (after its saving); a "discount" row has a negative price. */
export async function saveTripItem(
  tripId: string,
  item: { id?: string; name: string; category: string; qty: number; price: number; discount?: number; discount_label?: string | null; kind?: "item" | "discount" },
) {
  const name = item.name.trim().slice(0, 120);
  if (!tripId || !name) return { error: "Give it a name." };
  const kind = item.kind === "discount" ? "discount" : "item";
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const row =
    kind === "discount"
      ? { name, category: "Other", qty: 1, price: -r2(Math.abs(item.price)), discount: 0, discount_label: null, kind }
      : {
          name,
          category: item.category.slice(0, 40) || CATEGORIES[0],
          qty: item.qty > 0 ? Math.round(item.qty * 1000) / 1000 : 1,
          price: Math.max(0, r2(item.price)),
          discount: Math.max(0, r2(item.discount ?? 0)),
          discount_label: (item.discount ?? 0) > 0 ? item.discount_label?.trim().slice(0, 60) || "Saving" : null,
          kind,
        };
  const cols = "id,name,category,qty,price,discount,discount_label,kind";
  const supabase = await createClient();
  const q = item.id
    ? supabase.from("shopping_items").update(row).eq("id", item.id).select(cols).single()
    : supabase.from("shopping_items").insert({ ...row, trip_id: tripId }).select(cols).single();
  const { data, error } = await q;
  if (error || !data) return { error: "Could not save. Please try again." };
  refresh(tripId);
  return { item: data as SavedTripItem };
}

export async function removeTripItem(tripId: string, id: string) {
  const supabase = await createClient();
  await supabase.from("shopping_items").delete().eq("id", id);
  refresh(tripId);
}
