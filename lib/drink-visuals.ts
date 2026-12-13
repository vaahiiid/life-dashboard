// Shared by server pages and client components (so not in a "use client" file).

export type VesselKind = "shot" | "cup" | "glass" | "mug" | "bottle" | "tumbler";

/** Which drawing fits a cup or bottle: by its name first, then by its size. */
export function vesselKind(name: string, ml: number): VesselKind {
  const n = name.toLowerCase();
  if (/stanley|tumbler|flask|yeti/.test(n)) return "tumbler";
  if (/bottle/.test(n)) return "bottle";
  if (/mug/.test(n)) return "mug";
  if (/glass/.test(n)) return "glass";
  if (/shot|espresso/.test(n)) return "shot";
  if (/cup/.test(n)) return ml >= 350 ? "mug" : "cup";
  if (ml <= 90) return "shot";
  if (ml <= 200) return "cup";
  if (ml <= 280) return "glass";
  if (ml <= 450) return "mug";
  if (ml <= 1000) return "bottle";
  return "tumbler";
}

/** A colour for each kind of drink, so the liquid looks right. */
export function drinkColor(name: string): string {
  const n = name.toLowerCase();
  if (/matcha|green tea/.test(n)) return "#7cb518";
  if (/herbal|mint|chamomile|rooibos/.test(n)) return "#b5c934";
  if (/latte|cappuccino|flat white|mocha|macchiato|milk/.test(n)) return /milk/.test(n) && !/latte/.test(n) ? "#efe9df" : "#c69c6d";
  if (/espresso|coffee|americano/.test(n)) return "#6b3f22";
  if (/tea/.test(n)) return "#c2681b";
  if (/cola|coke|pepsi/.test(n)) return "#4a2511";
  if (/energy|red bull|monster/.test(n)) return "#f5c518";
  if (/juice|orange/.test(n)) return "#fb9a2c";
  if (/smoothie/.test(n)) return "#e0457b";
  return "#38bdf8";
}

