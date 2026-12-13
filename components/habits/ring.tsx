"use client";

import { motion } from "motion/react";

/** Animated progress ring with content in the middle. */
export function Ring({ size, stroke, value, color, track, children }: { size: number; stroke: number; value: number; color: string; track: string; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <span className="relative inline-flex flex-none items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} initial={false} animate={{ strokeDashoffset: c * (1 - v) }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
      </svg>
      <span className="relative flex items-center justify-center">{children}</span>
    </span>
  );
}
