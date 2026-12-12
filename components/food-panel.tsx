"use client";

import { useOptimistic, useState, useTransition } from "react";
import { logFood } from "@/app/food/actions";
import { cn } from "@/lib/utils";

type F = { id: string; name: string; emoji: string; portion: string | null; kcal: number; protein_g: number };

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

export function FoodPanel({ foods, kcal, protein, goal, proteinGoal, compact = false }: { foods: F[]; kcal: number; protein: number; goal: number; proteinGoal: number; compact?: boolean }) {
  const [times, setTimes] = useState(1);
  const [, start] = useTransition();
  const [state, add] = useOptimistic({ kcal, protein }, (s, t: { k: number; p: number }) => ({ kcal: s.kcal + t.k, protein: s.protein + t.p }));
  const [last, setLast] = useState<string | null>(null);

  function tap(f: F) {
    const k = Math.round(f.kcal * times);
    setLast(`${f.emoji} ${f.name} +${k} kcal`);
    start(async () => {
      add({ k, p: Math.round(Number(f.protein_g) * times) });
      const fd = new FormData();
      fd.set("food_id", f.id);
      fd.set("times", String(times));
      await logFood(fd);
    });
  }

  const shown = compact ? foods.slice(0, 4) : foods;
  return (
    <div className={cn("flex gap-5", compact ? "items-center" : "flex-col items-center sm:flex-row sm:items-center")}>
      <div className="flex-none"><CalorieRing kcal={state.kcal} goal={goal} size={compact ? 120 : 170} /></div>
      <div className="min-w-0 flex-1">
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
        {!compact && foods.length > 0 && (
          <div className="mt-3 inline-flex rounded-full border p-0.5 text-sm" role="group" aria-label="Portion">
            {[0.5, 1, 1.5, 2].map((x) => (
              <button key={x} type="button" data-variant="ghost" onClick={() => setTimes(x)} className={cn("rounded-full px-3 py-1", times === x ? "bg-secondary font-semibold text-secondary-foreground" : "text-muted-foreground")}>
                {x === 0.5 ? "½" : x === 1.5 ? "1½" : x}×
              </button>
            ))}
          </div>
        )}
        {shown.length > 0 ? (
          <div className={cn("mt-3 grid gap-2", compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3")}>
            {shown.map((f) => (
              <button key={f.id} type="button" data-variant="outline" onClick={() => tap(f)} className="drink-btn flex items-center gap-2 rounded-xl border bg-card px-3 py-2 text-left hover:bg-muted">
                <span className="text-xl" aria-hidden>{f.emoji}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{f.name}</span>
                  <span className="block text-xs text-muted-foreground">{Math.round(f.kcal * times)} kcal{f.portion ? ` · ${f.portion}` : ""}</span>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className="meta mt-3" style={{ whiteSpace: "normal" }}>Save foods you eat often and they appear here for one-tap logging.</p>
        )}
        {last && <p key={last + state.kcal} className="drink-toast meta mt-2">{last} added</p>}
      </div>
    </div>
  );
}
