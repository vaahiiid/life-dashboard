"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { syncCalendars } from "@/lib/calendar";

/** Fetch the latest from the user's calendar links now (instead of waiting up to 10 minutes). */
export async function syncNow() {
  const db = await createClient();
  const { data } = await db.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return false;
  await syncCalendars(db, userId, { force: true });
  revalidatePath("/calendar");
  revalidatePath("/");
  return true;
}
