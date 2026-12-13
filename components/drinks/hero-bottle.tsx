"use client";

import { AnimatePresence, animate, motion, useMotionValue, useTransform } from "motion/react";
import { useEffect, useId } from "react";

/** Counts smoothly from the old number to the new one. */
export function Counter({ value, format }: { value: number; format: (v: number) => string }) {
  const mv = useMotionValue(value);
  const text = useTransform(mv, (v) => format(v));
  useEffect(() => {
    const c = animate(mv, value, { duration: 0.8, ease: [0.2, 0.8, 0.2, 1] });
    return () => c.stop();
  }, [value, mv]);
  return <motion.span>{text}</motion.span>;
}

/**
 * The big water bottle. The water rises with a spring when you add a drink,
 * a drop of the drink's colour falls in, and it ripples.
 */
export function HeroBottle({ pct, pour, height = 260 }: { pct: number; pour: { key: number; color: string } | null; height?: number }) {
  const id = useId().replace(/:/g, "");
  const p = Math.max(0, Math.min(1, pct));
  const top = 46;
  const bottom = 292;
  const level = p === 0 ? bottom + 14 : bottom - (bottom - top) * p;
  const body = "M70 14 L130 14 L130 34 Q168 48 168 92 L168 280 Q168 304 144 304 L56 304 Q32 304 32 280 L32 92 Q32 48 70 34 Z";
  const inside = "M74 40 L126 40 Q160 54 160 94 L160 278 Q160 296 142 296 L58 296 Q40 296 40 278 L40 94 Q40 54 74 40 Z";

  return (
    <svg viewBox="0 0 200 320" height={height} width={(height * 200) / 320} role="img" aria-label={`${Math.round(p * 100)}% of today's water goal`} style={{ overflow: "visible" }}>
      <defs>
        <clipPath id={`bin-${id}`}>
          <path d={inside} />
        </clipPath>
        <linearGradient id={`bw-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#67d4ff" />
          <stop offset="1" stopColor="#2563eb" />
        </linearGradient>
        <linearGradient id={`glass-${id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity=".55" />
          <stop offset=".25" stopColor="#fff" stopOpacity=".08" />
          <stop offset="1" stopColor="#fff" stopOpacity=".2" />
        </linearGradient>
      </defs>

      {/* Measuring marks every 25% */}
      {[0.25, 0.5, 0.75].map((m) => (
        <g key={m}>
          <line x1="164" x2="176" y1={bottom - (bottom - top) * m} y2={bottom - (bottom - top) * m} stroke="currentColor" strokeOpacity=".25" strokeWidth="2" />
          <text x="180" y={bottom - (bottom - top) * m + 4} fontSize="11" fill="currentColor" fillOpacity=".4">{m * 100}%</text>
        </g>
      ))}

      <path d={inside} fill="color-mix(in srgb, #38bdf8 7%, transparent)" />
      <g clipPath={`url(#bin-${id})`}>
        <motion.g initial={false} animate={{ y: level }} transition={{ type: "spring", stiffness: 70, damping: 12, mass: 1.1 }}>
          <motion.path
            d="M-200 0 q 25 -10 50 0 t 50 0 t 50 0 t 50 0 t 50 0 t 50 0 t 50 0 t 50 0 t 50 0 t 50 0 V 340 H -200 Z"
            fill={`url(#bw-${id})`}
            opacity=".55"
            animate={{ x: [0, 100] }}
            transition={{ duration: 3.2, ease: "linear", repeat: Infinity }}
          />
          <motion.path
            d="M-200 6 q 25 -8 50 0 t 50 0 t 50 0 t 50 0 t 50 0 t 50 0 t 50 0 t 50 0 t 50 0 t 50 0 V 340 H -200 Z"
            fill={`url(#bw-${id})`}
            animate={{ x: [100, 0] }}
            transition={{ duration: 4.6, ease: "linear", repeat: Infinity }}
          />
          {p > 0.04 &&
            [60, 100, 130, 80].map((x, i) => (
              <motion.circle
                key={i}
                cx={x}
                r={2 + (i % 3)}
                fill="#fff"
                initial={{ cy: 260, opacity: 0 }}
                animate={{ cy: [240, 20], opacity: [0, 0.7, 0] }}
                transition={{ duration: 3 + i * 0.6, repeat: Infinity, delay: i * 0.9, ease: "easeIn" }}
              />
            ))}
        </motion.g>

        {/* A drop falls in and makes a ripple */}
        <AnimatePresence>
          {pour && (
            <motion.g key={pour.key}>
              <motion.ellipse
                cx="100"
                rx="7"
                ry="10"
                fill={pour.color}
                initial={{ cy: -10, opacity: 1 }}
                animate={{ cy: Math.max(60, level), opacity: [1, 1, 0] }}
                transition={{ duration: 0.55, ease: "easeIn" }}
              />
              <motion.ellipse
                cx="100"
                cy={Math.max(60, level)}
                fill="none"
                stroke="#fff"
                strokeWidth="3"
                initial={{ rx: 4, ry: 2, opacity: 0 }}
                animate={{ rx: 60, ry: 10, opacity: [0, 0.8, 0] }}
                transition={{ duration: 0.9, delay: 0.5 }}
              />
            </motion.g>
          )}
        </AnimatePresence>
      </g>
      <path d={body} fill={`url(#glass-${id})`} />
      <path d={body} fill="none" stroke="color-mix(in srgb, #0ba5ec 50%, currentColor)" strokeOpacity=".5" strokeWidth="5" strokeLinejoin="round" />
      <rect x="64" y="2" width="72" height="18" rx="6" fill="#0ba5ec" />
      <path d="M52 70 L52 260" stroke="#fff" strokeOpacity=".55" strokeWidth="7" strokeLinecap="round" />
    </svg>
  );
}
