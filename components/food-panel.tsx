"use client";

import { useOptimistic, useState, useTransition } from "react";
import { motion } from "motion/react";
import { toast } from "sonner";
import { ScanBarcode, Search } from "lucide-react";
import { quickAdd } from "@/app/food/actions";
import { AddFood } from "@/components/food/add-food";
import { MEAL_LABEL, mealNow, NUTRIENTS, type RecentFood } from "@/lib/food";
import { cn } from "@/lib/utils";

/** Ring that fills as you eat; turns amber past the goal. */
export function CalorieRing({ kcal, goal, size = 170 }: { kcal: number; goal: number; size?: number }) {
  const p = Math.min(1, kcal / goal);
  const over = kcal > goal;
  const r = 15.5;
  const c = 2 * Math.PI * r;
  const left = goal - kcal;
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" role="img" aria-label={`${kcal} of ${goal} kcal`}>
      <defs>
        <linearGradient id="kcal-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={over ? "#f79009" : "#12b76a"} />
          <stop offset="1" stopColor={over ? "#f04438" : "#465fff"} />
        </linearGradient>
      </defs>
      <circle cx="18" cy="18" r={r} fill="none" stroke="color-mix(in srgb, #12b76a 14%, transparent)" strokeWidth="3.2" />
      {p > 0 && <circle cx="18" cy="18" r={r} fill="none" stroke="url(#kcal-grad)" strokeWidth="3.2" strokeLinecap="round"
        strokeDasharray={`${p * c} ${c}`} transform="rotate(-90 18 18)" style={{ transition: "stroke-dasharray .8s cubic-bezier(.2,.8,.2,1)" }} />}
      <text x="18" y="17.2" textAnchor="middle" fontSize="6.4" fontWeight="700" fill="currentColor">{Math.abs(left)}</text>
      <text x="18" y="22.6" textAnchor="middle" fontSize="2.6" fill="var(--muted-foreground)">{left >= 0 ? "kcal left" : "kcal over"}</text>
    </svg>
  );
}

/** Calories today, with one search box (and scan) to add food, plus one-tap recent foods. */
export function FoodPanel({ kcal, protein, goal, proteinGoal, recents, compact = false }: { kcal: number; protein: number; goal: number; proteinGoal: number; recents: RecentFood[]; compact?: boolean }) {
  const [, start] = useTransition();
  const [state, add] = useOptimistic({ kcal, protein }, (s, t: { k: number; p: number }) => ({ kcal: s.kcal + t.k, protein: s.protein + t.p }));
  const [adding, setAdding] = useState<null | { scan: boolean }>(null);
  const meal = mealNow();

  function again(r: RecentFood) {
    const fd = new FormData();
    fd.set("name", r.name); fd.set("emoji", r.emoji); fd.set("kcal", String(r.kcal)); fd.set("meal", meal);
    for (const n of NUTRIENTS) fd.set(n.key, String(r[n.key]));
    if (r.grams) fd.set("grams", String(r.grams));
    if (r.ref) fd.set("ref", r.ref);
    if (r.portion) fd.set("portion", r.portion);
    if (r.barcode) fd.set("barcode", r.barcode);
    navigator.vibrate?.(20);
    start(async () => {
      add({ k: r.kcal, p: Math.round(r.protein_g) });
      await quickAdd(fd);
      toast.success(`${r.emoji} ${r.name} · +${r.kcal} kcal`);
    });
  }

  const quick = recents.slice(0, compact ? 4 : 6);
  return (
    <div>
      <div className={cn("flex gap-5", compact ? "items-center" : "flex-col items-center sm:flex-row sm:items-center")}>
        <div className="flex-none"><CalorieRing kcal={state.kcal} goal={goal} size={compact ? 120 : 170} /></div>
        <div className="w-full min-w-0 flex-1">
          <p className="text-3xl font-bold tabular-nums" style={{ color: "#12a26b" }}>
            {state.kcal} <span className="text-base font-medium text-muted-foreground">of {goal} kcal</span>
          </p>
          {proteinGoal > 0 ? (
            <div className="mt-1">
              <p className="meta">💪 Protein {state.protein} of {proteinGoal} g</p>
              <div className="mt-1 h-2 w-full max-w-xs overflow-hidden rounded-full" style={{ background: "color-mix(in srgb, #7a5af8 15%, transparent)" }}>
                <div className="h-full rounded-full" style={{ width: `${Math.min(100, (state.protein / proteinGoal) * 100)}%`, background: "#7a5af8", transition: "width .6s ease" }} />
              </div>
            </div>
          ) : (
            <p className="meta">💪 Protein {state.protein} g</p>
          )}
          <div className="relative mt-3">
            <button type="button" data-variant="ghost" onClick={() => setAdding({ scan: false })} className="flex h-12 w-full items-center gap-2.5 rounded-2xl border bg-card pl-3.5 pr-14 text-left text-muted-foreground shadow-sm hover:bg-muted/50">
              <Search className="size-5 flex-none" /> <span className="truncate">Search food or scan</span>
            </button>
            <button type="button" data-variant="ghost" onClick={() => setAdding({ scan: true })} aria-label="Scan a barcode" className="absolute right-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-xl bg-[#12b76a] text-white">
              <ScanBarcode className="size-5" />
            </button>
          </div>
        </div>
      </div>
      {quick.length > 0 && (
        <div className="mt-3">
          <p className="mb-1.5 text-xs font-medium text-muted-foreground">Again? One tap adds it to {MEAL_LABEL[meal].toLowerCase()}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {quick.map((r) => (
              <motion.button key={r.key} type="button" data-variant="outline" whileTap={{ scale: 0.95 }} onClick={() => again(r)} className="flex min-w-0 items-center gap-2 rounded-xl border bg-card px-3 py-2 text-left hover:bg-muted">
                <span className="text-xl" aria-hidden>{r.emoji}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{r.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{r.kcal} kcal{r.portion ? ` · ${r.portion}` : ""}</span>
                </span>
              </motion.button>
            ))}
          </div>
        </div>
      )}
      <AddFood open={!!adding} startScan={!!adding?.scan} onClose={() => setAdding(null)} meal={meal} recents={recents} />
    </div>
  );
}
