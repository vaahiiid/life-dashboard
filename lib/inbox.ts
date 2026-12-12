import { createHash, randomBytes } from "node:crypto";
import ical, { type VEvent } from "node-ical";
import { findJoinLink } from "./calendar";

export function newInboxToken() {
  return `ld_${randomBytes(24).toString("base64url")}`;
}
export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export type IncomingEmail = {
  id: string;
  from?: string;
  subject?: string;
  date?: string;
  body?: string;
  ics?: string[];
};

export type Invite = { uid: string; title: string; starts_at: string; ends_at: string | null; location: string | null; join_link: string | null; cancelled: boolean };

function text(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "object" && "val" in (v as Record<string, unknown>)) return String((v as { val: unknown }).val ?? "");
  return String(v);
}

/** Reads meeting invites (.ics attachments) from an email. */
export function readInvites(ics: string[], body: string): Invite[] {
  const out: Invite[] = [];
  for (const raw of ics.slice(0, 3)) {
    let parsed: ReturnType<typeof ical.sync.parseICS>;
    try {
      parsed = ical.sync.parseICS(raw.slice(0, 200_000));
    } catch {
      continue;
    }
    const method = text((parsed as { vcalendar?: { method?: unknown } }).vcalendar?.method).toUpperCase();
    for (const item of Object.values(parsed)) {
      if (!item || (item as { type?: string }).type !== "VEVENT") continue;
      const ev = item as VEvent;
      if (!ev.start) continue;
      const start = new Date(ev.start);
      if (Number.isNaN(start.getTime())) continue;
      out.push({
        uid: text(ev.uid) || `${text(ev.summary)}|${start.toISOString()}`,
        title: text(ev.summary) || "(no title)",
        starts_at: start.toISOString(),
        ends_at: ev.end ? new Date(ev.end).toISOString() : null,
        location: text(ev.location) || null,
        join_link: findJoinLink(ev.location, (ev as { url?: unknown }).url, ev.description, body),
        cancelled: method === "CANCEL" || text((ev as { status?: unknown }).status).toUpperCase() === "CANCELLED",
      });
    }
  }
  return out;
}

const JOB = /\binterview|assessment centre|assessment center|online assessment|job offer|offer of employment|your application|application (for|to)|shortlisted|recruit|hiring|talent acquisition|candidate/i;
const BILL = /\binvoice|\bbill\b|bill is ready|statement is ready|payment due|amount due|due date|direct debit|renewal|renews|subscription|receipt|overdue|reminder to pay|pay now/i;
const MEETING = /\binvitation:|\binvite\b|teams meeting|zoom meeting|google meet|meeting request|calendar/i;

/** Guesses what an email is about, from its subject first and then its text. */
export function guessKind(subject: string, body: string): "job" | "bill" | "meeting" | "other" {
  const s = subject;
  if (JOB.test(s)) return "job";
  if (BILL.test(s)) return "bill";
  if (MEETING.test(s)) return "meeting";
  const b = body.slice(0, 1500);
  if (JOB.test(b)) return "job";
  if (BILL.test(b)) return "bill";
  if (MEETING.test(b)) return "meeting";
  return "other";
}

/** The largest £ amount near words like total, due or amount; else the first £ amount. */
export function findAmount(textIn: string): number | null {
  const t = textIn.slice(0, 6000);
  const near = [...t.matchAll(/(?:total|due|amount|balance|pay|payment)[^£\n]{0,40}£\s?(\d{1,3}(?:,\d{3})*(?:\.\d{2})?)/gi)].map((m) => Number(m[1].replace(/,/g, "")));
  const any = [...t.matchAll(/£\s?(\d{1,3}(?:,\d{3})*(?:\.\d{2})?)/g)].map((m) => Number(m[1].replace(/,/g, "")));
  const pick = near.length ? Math.max(...near) : any[0];
  return pick && Number.isFinite(pick) && pick > 0 && pick < 1_000_000 ? pick : null;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** A due date written like "due 15 January 2027" or "by 15/01/2027". */
export function findDueDate(textIn: string): string | null {
  const t = textIn.slice(0, 6000);
  let m = t.match(/(?:due|by|on or before|payment date|will be taken on|collected on)\D{0,20}(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\s+(\d{4})/i);
  if (m) {
    const mi = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
    if (mi >= 0) return `${m[3]}-${String(mi + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  m = t.match(/(?:due|by|on or before|payment date|will be taken on|collected on)\D{0,20}(\d{1,2})\/(\d{1,2})\/(\d{4})/i);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

/** The first web link in the email, skipping unsubscribe and tracking-pixel style links. */
export function findLink(body: string): string | null {
  const links = body.match(/https:\/\/[^\s<>"')\]]+/g) ?? [];
  return links.find((l) => !/unsubscribe|optout|opt-out|preferences|privacy|pixel|track|\.png|\.jpg|\.gif/i.test(l))?.slice(0, 500) ?? null;
}

/** The Google Apps Script the user pastes into script.google.com. */
export function appsScript(origin: string, token: string) {
  return `// Life Dashboard: sends meeting invites, bills and job emails from your Gmail to your dashboard.
// It runs by itself every 5 minutes. It only reads; it never sends, deletes or changes emails,
// except adding the label "life-dashboard" so the same email is not sent twice.

const DASHBOARD = "${origin}/api/inbox";
const TOKEN = "${token}"; // your private key. Do not share this script.
// Only emails still in your Gmail inbox. Archive an email in Gmail and it leaves the dashboard Inbox too.
const SEARCH = 'in:inbox newer_than:2d -label:life-dashboard ' +
  '(filename:ics OR subject:(invitation OR invite OR interview OR assessment OR invoice OR bill OR "payment due" OR "direct debit" OR renewal OR offer OR application))';

function sendToDashboard() {
  const label = GmailApp.getUserLabelByName("life-dashboard") || GmailApp.createLabel("life-dashboard");
  const threads = GmailApp.search(SEARCH, 0, 20);
  // Emails sent before and since archived in Gmail: the dashboard hides them as well.
  const archived = [];
  GmailApp.search("label:life-dashboard -in:inbox newer_than:30d", 0, 50).forEach(function (t) {
    t.getMessages().forEach(function (m) { archived.push(m.getId()); });
  });
  if (!threads.length && !archived.length) return;
  const messages = [];
  const me = Session.getActiveUser().getEmail().toLowerCase();
  threads.forEach(function (thread) {
    // The newest email in the conversation that someone else sent (your own replies are skipped).
    const fromOthers = thread.getMessages().filter(function (m) { return m.getFrom().toLowerCase().indexOf(me) < 0; });
    const m = fromOthers[fromOthers.length - 1];
    if (!m) return;
    const ics = m.getAttachments({ includeInlineImages: false })
      .filter(function (a) { return /\\.ics$/i.test(a.getName()) || /calendar/i.test(a.getContentType()); })
      .map(function (a) { return a.getDataAsString(); });
    messages.push({
      id: m.getId(),
      from: m.getFrom(),
      subject: m.getSubject(),
      date: m.getDate().toISOString(),
      body: m.getPlainBody().slice(0, 4000),
      ics: ics,
    });
  });
  const res = UrlFetchApp.fetch(DASHBOARD, {
    method: "post",
    contentType: "application/json",
    headers: { Authorization: "Bearer " + TOKEN },
    payload: JSON.stringify({ messages: messages, archived: archived }),
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() === 200) {
    threads.forEach(function (t) { t.addLabel(label); });
  } else {
    console.log("Dashboard said " + res.getResponseCode() + ": " + res.getContentText());
  }
}

// Run this once. It asks for permission, then runs sendToDashboard every 5 minutes.
function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("sendToDashboard").timeBased().everyMinutes(5).create();
  sendToDashboard();
}
`;
}
