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
