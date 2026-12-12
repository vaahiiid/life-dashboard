import { addDays } from "./dates";

/** 1 = Monday ... 7 = Sunday for a YYYY-MM-DD date. */
export function isoWeekday(isoDate: string): number {
  const d = new Date(`${isoDate}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

export const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Consecutive scheduled days ticked, counting back from today (today is allowed to be not yet done). */
export function streak(weekdays: number[], checked: Set<string>, today: string): number {
  let n = 0;
  let day = today;
  if (!checked.has(day)) day = addDays(day, -1);
  for (let i = 0; i < 400; i++) {
    if (weekdays.includes(isoWeekday(day))) {
      if (!checked.has(day)) break;
      n++;
    }
    day = addDays(day, -1);
  }
  return n;
}

export function daysLabel(weekdays: number[]): string {
  if (weekdays.length === 7) return "Every day";
  if (weekdays.join() === "1,2,3,4,5") return "Weekdays";
  if (weekdays.join() === "6,7") return "Weekends";
  return weekdays.map((d) => WEEKDAY_SHORT[d - 1]).join(", ");
}
