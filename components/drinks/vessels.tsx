"use client";

import { motion } from "motion/react";
import { useId } from "react";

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

// Outline and inside (where liquid can go) of each drawing, in a 100 x 120 box.
const SHAPES: Record<VesselKind, { body: string; inside: string; top: number; bottom: number; extra?: React.ReactNode }> = {
  shot: {
    body: "M30 62 L70 62 L66 92 Q65 98 58 98 L42 98 Q35 98 34 92 Z",
    inside: "M33 64 L67 64 L63.5 91 Q63 95 58 95 L42 95 Q37 95 36.5 91 Z",
    top: 64,
    bottom: 95,
    extra: (
      <>
        <path d="M70 70 Q80 70 79 78 Q78 86 68 85" fill="none" strokeWidth="4" />
        <ellipse cx="50" cy="102" rx="30" ry="4" />
      </>
    ),
  },
  cup: {
    body: "M22 48 L78 48 L72 92 Q70 102 58 102 L42 102 Q30 102 28 92 Z",
    inside: "M25 50 L75 50 L69.5 91 Q68 99 58 99 L42 99 Q32 99 30.5 91 Z",
    top: 50,
    bottom: 99,
    extra: (
      <>
        <path d="M77 58 Q92 58 90 72 Q88 84 72 84" fill="none" strokeWidth="5" />
        <ellipse cx="50" cy="107" rx="36" ry="5" />
      </>
    ),
  },
  glass: {
    body: "M26 22 L74 22 L68 104 Q67 110 60 110 L40 110 Q33 110 32 104 Z",
    inside: "M29 24 L71 24 L65.4 103 Q65 107 60 107 L40 107 Q35 107 34.6 103 Z",
    top: 24,
    bottom: 107,
  },
  mug: {
    body: "M20 30 L72 30 L72 100 Q72 110 62 110 L30 110 Q20 110 20 100 Z",
    inside: "M23 33 L69 33 L69 99 Q69 107 61 107 L31 107 Q23 107 23 99 Z",
    top: 33,
    bottom: 107,
    extra: <path d="M72 44 Q92 44 92 64 Q92 86 72 86" fill="none" strokeWidth="6" />,
  },
  bottle: {
    body: "M40 4 L60 4 L60 14 L58 16 Q72 24 72 40 L72 106 Q72 114 64 114 L36 114 Q28 114 28 106 L28 40 Q28 24 42 16 L40 14 Z",
    inside: "M44 18 L56 18 Q69 26 69 41 L69 105 Q69 111 63 111 L37 111 Q31 111 31 105 L31 41 Q31 26 44 18 Z",
    top: 22,
    bottom: 111,
    extra: <rect x="38" y="2" width="24" height="10" rx="3" />,
  },
  tumbler: {
    body: "M24 20 L76 20 L71 86 Q70 92 66 96 L66 108 Q66 116 58 116 L42 116 Q34 116 34 108 L34 96 Q30 92 29 86 Z",
    inside: "M27 24 L73 24 L68.2 85 Q67.5 90 63 94 L63 107 Q63 113 57 113 L43 113 Q37 113 37 107 L37 94 Q32.5 90 31.8 85 Z",
    top: 24,
    bottom: 113,
    extra: (
      <>
        <rect x="21" y="12" width="58" height="10" rx="4" />
        <path d="M60 12 L66 -4" fill="none" strokeWidth="4" strokeLinecap="round" />
        <path d="M76 30 Q94 30 94 50 L94 66 Q94 80 74 80" fill="none" strokeWidth="6" />
      </>
    ),
  },
};

/**
 * A drawn cup, glass, mug, bottle or tumbler, filled with the drink's colour.
 * Bigger containers are drawn taller, so sizes are easy to compare at a glance.
 */
export function Vessel({ kind, color, fill = 0.75, size = 56, scaleBySize, ml, animate = true }: { kind: VesselKind; color: string; fill?: number; size?: number; scaleBySize?: boolean; ml?: number; animate?: boolean }) {
  const id = useId().replace(/:/g, "");
  const s = SHAPES[kind];
  const f = Math.max(0, Math.min(1, fill));
  const level = s.bottom - (s.bottom - s.top) * f;
  // 30 ml is drawn at 55% height, 1.2 L at 100%.
  const k = scaleBySize && ml ? Math.max(0.55, Math.min(1, 0.55 + (Math.log(ml / 30) / Math.log(1200 / 30)) * 0.45)) : 1;
  const ink = "color-mix(in srgb, var(--foreground) 55%, transparent)";
  return (
    <svg viewBox="0 -8 100 128" width={size * k * 0.83} height={size * k} aria-hidden style={{ overflow: "visible" }}>
      <defs>
        <clipPath id={`in-${id}`}>
          <path d={s.inside} />
        </clipPath>
        <linearGradient id={`liq-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={color} stopOpacity=".75" />
          <stop offset="1" stopColor={color} />
        </linearGradient>
      </defs>
      <path d={s.inside} fill="color-mix(in srgb, var(--foreground) 5%, transparent)" />
      <g clipPath={`url(#in-${id})`}>
        <motion.g initial={animate ? { y: s.bottom - level } : false} animate={{ y: 0 }} transition={{ type: "spring", stiffness: 120, damping: 18 }}>
          <motion.path
            d={`M-60 ${level} q 10 -4 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 V 130 H -60 Z`}
            fill={`url(#liq-${id})`}
            animate={{ x: [0, 40] }}
            transition={{ duration: 2.4, ease: "linear", repeat: Infinity }}
          />
        </motion.g>
        <path d={`M34 ${s.top + 6} L38 ${s.bottom - 10}`} stroke="#fff" strokeOpacity=".45" strokeWidth="4" strokeLinecap="round" />
      </g>
      <g fill={ink} stroke={ink} strokeWidth="0">
        {s.extra}
      </g>
      <path d={s.body} fill="none" stroke={ink} strokeWidth="3.5" strokeLinejoin="round" />
    </svg>
  );
}
