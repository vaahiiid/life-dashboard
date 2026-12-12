const FROM = "Life Dashboard <noreply@notify.youfounder.co.uk>";
export const APP_URL = process.env.APP_URL || "https://life-dashboard-xi-roan.vercel.app";

export function esc(s: string | null | undefined): string {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Sends one email through Resend's API. Returns true when Resend accepted it. */
export async function sendEmail(to: string, subject: string, html: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("RESEND_API_KEY is not set");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [to], subject, html }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) console.error("Resend error", res.status, await res.text());
  return res.ok;
}

export function layout(title: string, body: string): string {
  return `<!doctype html><html><body style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;max-width:560px;margin:0 auto;padding:16px;color:#1a1a1a">
<h2 style="margin:0 0 12px">${esc(title)}</h2>${body}
<p style="margin-top:24px"><a href="${APP_URL}" style="color:#2563eb">Open your dashboard</a></p>
<p style="color:#888;font-size:12px">You can turn these emails off or change the time in Settings.</p></body></html>`;
}

export function section(heading: string, items: string[]): string {
  if (!items.length) return "";
  return `<h3 style="margin:18px 0 6px;font-size:15px">${esc(heading)}</h3><ul style="margin:0;padding-left:18px">${items
    .map((i) => `<li style="margin:4px 0">${i}</li>`)
    .join("")}</ul>`;
}
