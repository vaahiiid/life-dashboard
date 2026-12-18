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

/** What a trip cost: the total printed on the receipt (what was really paid), otherwise the items added up. */
export function tripTotal(t: { receipt_total: number | null; shopping_items: { price: number }[] }) {
  if (t.receipt_total != null && Number(t.receipt_total) > 0) return Number(t.receipt_total);
  return t.shopping_items.reduce((a, i) => a + Number(i.price), 0);
}

export const CATEGORY_EMOJI: Record<string, string> = {
  Groceries: "🛒", "Fruit & veg": "🥦", "Meat & fish": "🍗", Dairy: "🥛", Bakery: "🍞", Drinks: "🧃",
  Snacks: "🍫", Household: "🧻", "Personal care": "🧴", Baby: "🍼", Pets: "🐾", Other: "📦", "Not itemised": "🧾",
};
export const emojiFor = (category: string) => CATEGORY_EMOJI[category] ?? "🛒";

/** Order of a UK supermarket walk-round, so the list follows the aisles. */
export const AISLE_ORDER = ["Fruit & veg", "Bakery", "Meat & fish", "Dairy", "Groceries", "Snacks", "Drinks", "Household", "Personal care", "Baby", "Pets", "Other"];

const GUESS: [string, RegExp][] = [
  ["Fruit & veg", /\b(apple|banana|orange|lemon|lime|grape|berr|melon|mango|pear|peach|plum|kiwi|avocado|tomato|potato|onion|garlic|carrot|pepper|cucumber|lettuce|salad|spinach|kale|broccoli|cauliflower|cabbage|courgette|aubergine|mushroom|leek|celery|herb|coriander|parsley|mint|ginger|veg|fruit|date|fig|pomegranate)/i],
  ["Meat & fish", /\b(chicken|beef|lamb|pork|mince|steak|bacon|sausage|ham|turkey|fish|salmon|tuna|cod|prawn|haddock|mackerel|meat|burger|kebab)/i],
  ["Dairy", /\b(milk|cheese|yog|butter|cream|egg|feta|halloumi|mozzarella|cheddar|kefir|doogh|labneh)/i],
  ["Bakery", /\b(bread|loaf|roll|bagel|wrap|pitta|naan|croissant|baguette|cake|muffin|lavash|barbari|sangak)/i],
  ["Drinks", /\b(water|juice|cola|coke|pepsi|lemonade|squash|tea|coffee|beer|wine|drink|soda|sparkling)/i],
  ["Snacks", /\b(crisp|chocolate|biscuit|sweet|nut|pistachio|almond|popcorn|snack|cookie|ice cream)/i],
  ["Household", /\b(toilet|kitchen roll|tissue|bin bag|washing|detergent|fairy|bleach|sponge|foil|cling|clean|soap powder|dishwasher|bag)/i],
  ["Personal care", /\b(shampoo|conditioner|toothpaste|toothbrush|deodorant|razor|shower gel|soap|lotion|sun cream|plaster|paracetamol|ibuprofen)/i],
  ["Baby", /\b(nappy|nappies|wipes|formula|baby)/i],
  ["Pets", /\b(cat food|dog food|litter|pet)/i],
  ["Groceries", /\b(rice|pasta|flour|sugar|oil|salt|spice|sauce|beans|lentil|tin|cereal|oats|honey|jam|stock|noodle)/i],
];

/** Best guess of the aisle for a typed item, e.g. "2 bananas" -> Fruit & veg. */
export function guessCategory(name: string) {
  for (const [cat, re] of GUESS) if (re.test(name)) return cat;
  return "Groceries";
}

const SHOP_COLOURS: [RegExp, string][] = [
  [/tesco/i, "#00539f"], [/sainsbury/i, "#f06c00"], [/asda/i, "#68a51c"], [/aldi/i, "#00205b"], [/lidl/i, "#0050aa"],
  [/morrison/i, "#00563f"], [/waitrose/i, "#5c8b2f"], [/co-?op/i, "#00b1e7"], [/m ?& ?s|marks/i, "#1b1b1b"], [/iceland/i, "#d2212e"],
  [/costco/i, "#e31837"], [/boots/i, "#05054b"], [/b ?& ?m/i, "#5b2c86"], [/ocado/i, "#6b2c91"],
];
/** A steady colour for a shop's round badge (known UK shops get their usual colour). */
export function shopColour(shop: string) {
  for (const [re, c] of SHOP_COLOURS) if (re.test(shop)) return c;
  let h = 0;
  for (const ch of shop) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${h} 55% 42%)`;
}
