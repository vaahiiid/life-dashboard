"use client";

import { motion } from "motion/react";
import { Counter } from "@/components/drinks/hero-bottle";
import { NUTRIENTS, type FoodGoals, type Macros, type NutrientKey } from "@/lib/food";

const meta = (k: NutrientKey) => NUTRIENTS.find((n) => n.key === k)!;

function Ring({ k, value, target, isGoal }: { k: NutrientKey; value: number; target: number; isGoal: boolean }) {
  const n = meta(k);
  const p = Math.min(1, target ? value / target : 0);
  const r = 15.5;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex flex-col items-center">
      <div className="relative size-24">
        <svg viewBox="0 0 36 36" className="size-full -rotate-90" aria-hidden>
          <circle cx="18" cy="18" r={r} fill="none" stroke={`color-mix(in srgb, ${n.color} 15%, transparent)`} strokeWidth="3.4" />
          <motion.circle cx="18" cy="18" r={r} fill="none" stroke={n.color} strokeWidth="3.4" strokeLinecap="round" initial={{ strokeDasharray: `0 ${c}` }} animate={{ strokeDasharray: `${p * c} ${c}` }} transition={{ type: "spring", stiffness: 60, damping: 15 }} />
        </svg>
        <span className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-lg font-bold tabular-nums leading-none"><Counter value={value} format={(v) => `${Math.round(v)}`} /></span>
          <span className="text-[10px] text-muted-foreground">of {target}g</span>
        </span>
      </div>
      <p className="mt-1 text-sm font-semibold" style={{ color: n.color }}>{n.short}</p>
      <p className="text-[10px] text-muted-foreground">{isGoal ? (value >= target ? "goal hit 🎉" : `${Math.round(target - value)}g to go`) : "UK reference"}</p>
    </div>
  );
}

function Bar({ k, value, target, limit, isSet }: { k: NutrientKey; value: number; target: number; limit: boolean; isSet: boolean }) {
  const n = meta(k);
  const p = target ? value / target : 0;
  const bad = limit && p > 1;
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium">{n.short}</span>
        <span className="tabular-nums text-muted-foreground"><strong className="text-foreground">{value}</strong> / {target}g {limit ? (isSet ? "limit" : "max") : "goal"}</span>
      </div>
      <div className="mt-1 h-2.5 overflow-hidden rounded-full" style={{ background: `color-mix(in srgb, ${n.color} 15%, transparent)` }}>
        <motion.div className="h-full rounded-full" initial={{ width: 0 }} animate={{ width: `${Math.min(100, p * 100)}%` }} transition={{ type: "spring", stiffness: 70, damping: 16 }} style={{ background: bad ? "#f04438" : n.color }} />
      </div>
    </div>
  );
}

/** Protein, carbs and fat rings, then fibre (aim high) and sugar, saturates, salt (keep low). */
export function MacroSummary({ macros, goals }: { macros: Macros; goals: FoodGoals }) {
  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        <Ring k="protein_g" value={macros.protein_g} target={goals.protein || 50} isGoal={!!goals.protein} />
        <Ring k="carbs_g" value={macros.carbs_g} target={goals.carbs || 260} isGoal={!!goals.carbs} />
        <Ring k="fat_g" value={macros.fat_g} target={goals.fat || 70} isGoal={!!goals.fat} />
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Bar k="fibre_g" value={macros.fibre_g} target={goals.fibre || 30} limit={false} isSet={!!goals.fibre} />
        <Bar k="sugar_g" value={macros.sugar_g} target={goals.sugar || 90} limit isSet={!!goals.sugar} />
        <Bar k="sat_fat_g" value={macros.sat_fat_g} target={20} limit isSet={false} />
        <Bar k="salt_g" value={macros.salt_g} target={goals.salt || 6} limit isSet={!!goals.salt} />
      </div>
    </div>
  );
}
