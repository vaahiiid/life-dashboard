import { addDays } from "@/lib/dates";
import { isoWeekday } from "@/lib/habits";

export const CATEGORIES = ["Groceries", "Fruit & veg", "Meat & fish", "Dairy", "Bakery", "Drinks", "Snacks", "Household", "Personal care", "Baby", "Pets", "Other"];

/** Monday of the week that holds this date (YYYY-MM-DD). */
export function weekStart(day: string) {
  return addDays(day, 1 - isoWeekday(day));
}

/** Same item name however it was typed: "Milk 2L " and "milk 2l" match. */
export function itemKey(name: string) {
  return name.toLowerCase().replace(/\s+/g, " ").trim();
}

export function shortDay(day: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
}

/** What a trip cost: the items if listed, otherwise the receipt total. */
export function tripTotal(t: { receipt_total: number | null; shopping_items: { price: number }[] }) {
  const items = t.shopping_items.reduce((a, i) => a + Number(i.price), 0);
  return t.shopping_items.length ? items : Number(t.receipt_total ?? 0);
}
