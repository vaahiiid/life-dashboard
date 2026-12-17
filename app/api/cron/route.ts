import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncCalendars } from "@/lib/calendar";
import { ensureBills, monthOf, storedUpTo } from "@/lib/bills";
import { londonToday } from "@/lib/dates";
import { DIGEST_WINDOW_HOURS, eveningRecap, londonHour, morningDigest, reminders, type Profile } from "@/lib/emails";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MIN = 60_000;

export async function POST(request: NextRequest) {
  const token = request.headers.get("x-cron-token") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(token)) return NextResponse.json({ error: "unauthorised" }, { status: 401 });

  const db = createAdminClient();
  // One-time token: valid only if the database created it in the last 10 minutes. Used once.
  const { data: used } = await db
    .from("cron_tokens")
    .delete()
    .eq("token", token)
    .gte("created_at", new Date(Date.now() - 10 * MIN).toISOString())
    .select("token");
  if (!used?.length) return NextResponse.json({ error: "unauthorised" }, { status: 401 });

  const now = new Date();
  const hour = londonHour(now);
  // Each month's fixed bills appear on the 1st (and up to 3 days early, for the 2-day reminder).
  await ensureBills(db, [...new Set([monthOf(londonToday(now)), storedUpTo(londonToday(now))])]).catch((e) => console.error("bills", e));

  const { data: profiles } = await db
    .from("profiles")
    .select("id,email,display_name,digest_hour,digest_enabled,reminders_enabled,recap_enabled,recap_hour");

  const results = await Promise.allSettled(
    ((profiles ?? []) as Profile[])
      .filter((p) => p.email)
      .map(async (p) => {
        await syncCalendars(db, p.id).catch((e) => console.error("sync", p.id, e));
        if (p.digest_enabled && hour >= p.digest_hour && hour < p.digest_hour + DIGEST_WINDOW_HOURS) {
          await morningDigest(db, p, now);
        }
        if (p.recap_enabled && hour >= p.recap_hour && hour < p.recap_hour + DIGEST_WINDOW_HOURS) {
          await eveningRecap(db, p, now);
        }
        if (p.reminders_enabled) await reminders(db, p, now);
      }),
  );
  const failed = results.filter((r) => r.status === "rejected");
  failed.forEach((r) => console.error("cron user failed", (r as PromiseRejectedResult).reason));
  return NextResponse.json({ users: results.length, failed: failed.length });
}
