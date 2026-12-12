import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { findAmount, findDueDate, findLink, guessKind, hashToken, readInvites, type IncomingEmail } from "@/lib/inbox";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Receives emails from the user's own Google Apps Script (see Settings > Gmail).
 * The script proves who it is with a secret key; only its SHA-256 is stored.
 */
export async function POST(request: NextRequest) {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.replace(/^Bearer\s+/i, "").trim();
  if (!/^ld_[\w-]{20,}$/.test(token)) return NextResponse.json({ error: "unauthorised" }, { status: 401 });

  const db = createAdminClient();
  const { data: owner } = await db.from("inbox_tokens").select("user_id").eq("token_hash", hashToken(token)).maybeSingle();
  if (!owner) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  const userId = owner.user_id as string;

  const body = (await request.json().catch(() => null)) as { messages?: IncomingEmail[]; archived?: unknown[] } | null;
  const messages = (body?.messages ?? []).filter((m) => m && typeof m.id === "string").slice(0, 60);
  await db.from("inbox_tokens").update({ last_used_at: new Date().toISOString() }).eq("user_id", userId);

  // Archived in Gmail: hide from the dashboard Inbox too (only ones still waiting there).
  const archived = (body?.archived ?? []).filter((x): x is string => typeof x === "string").map((x) => x.slice(0, 200)).slice(0, 200);
  let hidden = 0;
  if (archived.length) {
    const { data } = await db.from("inbox_items").update({ status: "dismissed" }).eq("user_id", userId).eq("status", "new").in("message_id", archived).select("id");
    hidden = data?.length ?? 0;
  }
  if (!messages.length) return NextResponse.json({ ok: true, meetings: 0, items: 0, hidden });

  let meetings = 0;
  let items = 0;
  let feedId: string | null = null;

  for (const m of messages) {
    const subject = String(m.subject ?? "").slice(0, 300) || "(no subject)";
    const text = String(m.body ?? "").slice(0, 4000);
    const invites = readInvites(Array.isArray(m.ics) ? m.ics.map(String) : [], text);

    if (invites.length) {
      if (!feedId) feedId = await emailFeed(db, userId);
      for (const inv of invites) {
        if (inv.cancelled) {
          await db.from("meetings").delete().eq("user_id", userId).eq("source_uid", inv.uid);
          continue;
        }
        // Already on the calendar (Google adds invites itself): skip, so it is not shown twice.
        const [{ data: byUid }, { data: byTime }] = await Promise.all([
          db.from("meetings").select("id").eq("user_id", userId).neq("feed_id", feedId).eq("source_uid", inv.uid).limit(1),
          db.from("meetings").select("id").eq("user_id", userId).neq("feed_id", feedId).eq("title", inv.title).eq("starts_at", inv.starts_at).limit(1),
        ]);
        const same = [...(byUid ?? []), ...(byTime ?? [])];
        if (same?.length) continue;
        // An updated invite replaces the old time.
        await db.from("meetings").delete().eq("feed_id", feedId).eq("source_uid", inv.uid);
        const { error } = await db.from("meetings").insert({
          user_id: userId,
          feed_id: feedId,
          source_uid: inv.uid,
          title: inv.title,
          starts_at: inv.starts_at,
          ends_at: inv.ends_at,
          location: inv.location,
          join_link: inv.join_link,
        });
        if (!error) meetings++;
      }
      continue;
    }

    const kind = guessKind(subject, text);
    const received = m.date && !Number.isNaN(Date.parse(m.date)) ? new Date(m.date).toISOString() : new Date().toISOString();
    const { data, error } = await db
      .from("inbox_items")
      .upsert(
        {
          user_id: userId,
          message_id: m.id.slice(0, 200),
          from_addr: String(m.from ?? "").slice(0, 200) || null,
          subject,
          received_at: received,
          snippet: text.replace(/\s+/g, " ").trim().slice(0, 400) || null,
          guess: kind,
          amount: kind === "bill" ? findAmount(`${subject}\n${text}`) : null,
          due_date: kind === "bill" ? findDueDate(text) : null,
          link: findLink(text),
        },
        { onConflict: "user_id,message_id", ignoreDuplicates: true },
      )
      .select("id");
    if (!error) items += data?.length ?? 0;
  }

  return NextResponse.json({ ok: true, meetings, items, hidden });
}

/** The user's "Email invites" calendar, created the first time an invite arrives. */
async function emailFeed(db: ReturnType<typeof createAdminClient>, userId: string): Promise<string> {
  const { data } = await db.from("calendar_feeds").select("id").eq("user_id", userId).eq("kind", "email").limit(1);
  if (data?.length) return data[0].id;
  const { data: made, error } = await db
    .from("calendar_feeds")
    .insert({ user_id: userId, name: "Email invites", kind: "email", ics_url: null })
    .select("id")
    .single();
  if (error || !made) throw new Error(error?.message ?? "could not create feed");
  return made.id;
}
