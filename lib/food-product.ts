import { NUTRIENTS, type Macros } from "@/lib/food";

export type Portion = { label: string; g: number };

/** A food to log: from the built-in USDA list, a pack from Open Food Facts, or something logged before. */
export type Product = {
  source: "usda" | "off" | "log";
  ref: string | null; // usda:<id> or off:<barcode>
  portions: Portion[]; // household measures such as "1 medium (UK)" with their weight
  lastPortion?: string | null;
  lastGrams?: number | null;
  emoji?: string;
  code: string;
  name: string;
  brand: string | null;
  quantity: string | null;
  image: string | null;
  drink: boolean;
  per100: { kcal: number | null } & Record<keyof Macros, number | null>;
  servingG: number | null;
  servingLabel: string | null;
  nutriscore: string | null;
  nova: number | null;
  ingredients: string | null;
  allergens: string[];
  traces: string[];
};

/** Nutrition for a given weight in g (or ml). */
export function forGrams(p: Product, grams: number): Macros & { kcal: number } {
  const f = grams / 100;
  const out = { kcal: Math.round((p.per100.kcal ?? 0) * f) } as Macros & { kcal: number };
  for (const n of NUTRIENTS) {
    const dp = n.key === "salt_g" ? 100 : 10;
    out[n.key] = Math.round((p.per100[n.key] ?? 0) * f * dp) / dp;
  }
  return out;
}
