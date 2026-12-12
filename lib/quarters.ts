import { londonToday } from "./dates";

/** This quarter and the next three, e.g. ["2026-Q4", "2027-Q1", ...]. */
export function upcomingQuarters(n = 4): string[] {
  const t = londonToday();
  let y = Number(t.slice(0, 4));
  let q = Math.floor((Number(t.slice(5, 7)) - 1) / 3) + 1;
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    out.push(`${y}-Q${q}`);
    q++;
    if (q > 4) {
      q = 1;
      y++;
    }
  }
  return out;
}
