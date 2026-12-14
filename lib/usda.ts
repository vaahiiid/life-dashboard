// Built-in food list: USDA FoodData Central, SR Legacy (public domain), about 7,400 generic foods
// with calories, macros and household portions. Built by scripts/build-usda-foods.py.
import data from "./data/usda-foods.json";
import type { Product } from "./food-product";

type Row = { i: number; n: string; c: number; k: number; p: number | null; cb: number | null; s: number | null; f: number | null; sf: number | null; fi: number | null; sa: number | null; pt: [string, number][] };
const ROWS = data as unknown as Row[];

// UK words → the US words USDA uses
const SYNONYMS: Record<string, string> = {
  aubergine: "eggplant", courgette: "zucchini", coriander: "cilantro", rocket: "arugula", prawn: "shrimp", prawns: "shrimp",
  mince: "ground", crisps: "potato chips", chips: "french fried", porridge: "oats", biscuit: "cookies", biscuits: "cookies",
  swede: "rutabaga", "spring onion": "scallions", sweets: "candies", yoghurt: "yogurt", jacket: "baked", mangetout: "snow peas",
  beetroot: "beets", "broad beans": "fava", chickpeas: "chickpeas", gammon: "ham", rapeseed: "canola", "icing sugar": "powdered sugar",
  "double cream": "heavy cream", "single cream": "light cream", jam: "jams", "skimmed": "nonfat", "semi skimmed": "2%",
  "semi-skimmed": "2%", candyfloss: "cotton candy", lolly: "ice pops", "minced beef": "beef ground", "kidney bean": "kidney beans",
};
// Everyday food groups first; branded fast food and restaurants last.
const CAT_RANK: Record<number, number> = { 1: 0, 9: 0, 11: 0, 5: 1, 15: 1, 10: 1, 13: 1, 16: 1, 12: 1, 20: 1, 8: 2, 18: 2, 4: 2, 14: 2, 2: 3, 6: 3, 7: 3, 17: 3, 19: 3, 22: 3, 21: 5, 25: 5, 36: 6, 35: 6 };
const STATE = /\b(raw|fresh|boiled|cooked|plain|whole)\b/;
const PROCESSED = /\b(dry|crumbs|breaded|canned|dried|dehydrated|powder|frozen|nuggets|tenders|sweetened|syrup|pickled|mix|skin|stalks|leaves|flour|bran|butter|paste|juice|sauce|soup|baby)\b/g;

/** Everyday measures first ("1 medium", "1 slice", "1 tbsp"), cups and packs last. */
function portionRank(label: string) {
  const l = label.toLowerCase();
  if (/\(uk\)/.test(l)) return 0;
  if (/\bmedium\b/.test(l)) return 1;
  if (/\b(small|large)\b/.test(l)) return 2;
  if (/\b(slice|piece|fruit|each|egg|breast|fillet|thigh|drumstick|roll|bar|cookie|biscuit|muffin|bagel|tortilla|pita)\b/.test(l)) return 3;
  if (/\b(tbsp|tsp|serving)\b/.test(l)) return 4;
  if (/\boz\b/.test(l)) return 5;
  if (/\bcup\b/.test(l)) return 6;
  return 7;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9%\s-]/g, " ").replace(/\s+/g, " ").trim();
const INDEX = ROWS.map((r) => ({ r, n: norm(r.n), first: norm(r.n.split(",")[0]) }));

const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** One pattern per word: plurals match singulars ("eggs" finds "Egg"), and the last word may be half typed. */
function patterns(q: string) {
  let s = norm(q);
  for (const [uk, us] of Object.entries(SYNONYMS)) s = s.replace(new RegExp(`\\b${uk}\\b`, "g"), us);
  const words = s.split(" ").filter(Boolean);
  return words.map((t, i) => {
    let body: string;
    if (t.length > 3 && t.endsWith("ies")) body = `${esc(t.slice(0, -3))}(y|ies)`;
    else if (t.length > 3 && t.endsWith("y")) body = `${esc(t.slice(0, -1))}(y|ies)`;
    else if (t.length > 3 && t.endsWith("oes")) body = `${esc(t.slice(0, -2))}(es)?`;
    else if (t.length > 3 && t.endsWith("s") && !t.endsWith("ss")) body = `${esc(t.slice(0, -1))}(s|es)?`;
    else body = `${esc(t)}(s|es)?`;
    const tail = i === words.length - 1 ? "[a-z]*" : "";
    return { word: t.replace(/(es|s)$/, ""), re: new RegExp(`(^|[ ,(])${body}${tail}($|[ ,)])`), exact: new RegExp(`(^|[ ,(])${body}($|[ ,)])`) };
  });
}

/** A short, friendly name: "Egg, whole, raw, fresh" → "Egg · whole, raw, fresh". */
export function niceName(n: string) {
  const [head, ...rest] = n.split(", ");
  return { title: head, detail: rest.join(", ") };
}

const CAT_EMOJI: Record<number, string> = { 1: "🧀", 2: "🌿", 4: "🧈", 5: "🍗", 6: "🍲", 7: "🌭", 8: "🥣", 9: "🍎", 10: "🥓", 11: "🥦", 12: "🥜", 13: "🥩", 14: "🥤", 15: "🐟", 16: "🫘", 17: "🍖", 18: "🍞", 19: "🍫", 20: "🍚", 21: "🍔", 22: "🍛", 25: "🍿", 36: "🍽️" };
function emojiFor(r: Row) {
  const n = r.n.toLowerCase();
  if (n.startsWith("egg")) return "🥚";
  if (/^milk|^yogurt/.test(n)) return n.startsWith("milk") ? "🥛" : "🥣";
  if (n.startsWith("bananas")) return "🍌";
  if (n.startsWith("apples")) return "🍎";
  if (n.startsWith("rice")) return "🍚";
  if (n.startsWith("bread")) return "🍞";
  if (n.startsWith("potato")) return "🥔";
  if (n.startsWith("avocado")) return "🥑";
  if (n.startsWith("tomato")) return "🍅";
  if (n.startsWith("strawberr")) return "🍓";
  if (n.startsWith("oats") || n.startsWith("oat")) return "🥣";
  return CAT_EMOJI[r.c] ?? "🍽️";
}

export function toProduct(r: Row): Product {
  const { title, detail } = niceName(r.n);
  const pts = r.pt.map(([label, g]) => ({ label, g })).sort((a, b) => portionRank(a.label) - portionRank(b.label));
  return {
    source: "usda", ref: `usda:${r.i}`, code: `usda:${r.i}`, emoji: emojiFor(r),
    name: detail ? `${title}, ${detail}` : title, brand: null, quantity: null, image: null, drink: r.c === 14,
    per100: { kcal: r.k, protein_g: r.p, carbs_g: r.cb, sugar_g: r.s, fat_g: r.f, sat_fat_g: r.sf, fibre_g: r.fi, salt_g: r.sa },
    portions: pts,
    servingG: pts[0]?.g ?? null, servingLabel: pts[0]?.label ?? null,
    nutriscore: null, nova: null, ingredients: null, allergens: [], traces: [],
  };
}

export function searchUsda(q: string, limit = 25): Product[] {
  const ps = patterns(q);
  if (!ps.length) return [];
  const scored: { r: Row; score: number }[] = [];
  for (const x of INDEX) {
    let ok = true;
    for (const p of ps) {
      if (!p.re.test(x.n)) { ok = false; break; }
    }
    if (!ok) continue;
    let score = 0;
    if (ps[0].re.test(x.first)) score -= 30;
    if (x.first === ps[0].word || x.first === `${ps[0].word}s` || x.first === `${ps[0].word}es`) score -= 25;
    else if (ps[0].re.test(x.n.split(",").slice(0, 2).join(","))) score -= 18; // "Fish, salmon, …"
    if (/^(egg|milk)/.test(x.n) && /\bwhole\b/.test(x.n) && !/yolk|white/.test(q)) score -= 4;
    if (!ps[ps.length - 1].exact.test(x.n)) score += 12; // only a longer word matched, e.g. "bread" → "breadfruit"
    score += (x.n.match(PROCESSED) ?? []).filter((w) => !q.toLowerCase().includes(w)).length * 9;
    if (ps.every((p) => p.re.test(x.first))) score -= 15;
    if (STATE.test(x.n)) score -= 6;
    if (/[A-Z]{3,}/.test(x.r.n) || /fast foods|restaurant/i.test(x.r.n)) score += 25;
    score += (CAT_RANK[x.r.c] ?? 4) * 5;
    score += x.n.length / 6;
    if (!x.r.pt.length) score += 8;
    scored.push({ r: x.r, score });
  }
  return scored.sort((a, b) => a.score - b.score).slice(0, limit).map((s) => toProduct(s.r));
}

export function usdaById(id: number): Product | null {
  const r = ROWS.find((x) => x.i === id);
  return r ? toProduct(r) : null;
}
