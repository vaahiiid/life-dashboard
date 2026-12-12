"use client";

import { useOptimistic, useState, useTransition } from "react";
import { logDrink } from "@/app/drinks/actions";
import { cn } from "@/lib/utils";

type T = { id: string; name: string; emoji: string; ml: number; water_pct: number; caffeine_mg: number };

function litres(ml: number) {
  return ml >= 1000 ? `${(ml / 1000).toFixed(ml % 1000 ? 2 : 1).replace(/0$/, "")} L` : `${ml} ml`;
}

/** A glass that fills up as you drink. */
export function Glass({ pct, size = 150 }: { pct: number; size?: number }) {
  const p = Math.max(0, Math.min(1, pct));
  const top = 14, bottom = 186; // inside of the glass
  const y = bottom - (bottom - top) * p;
  return (
    <svg viewBox="0 0 140 200" width={size * 0.7} height={size} role="img" aria-label={`${Math.round(p * 100)}% of water goal`} className="drop-shadow-sm">
      <defs>
        <clipPath id="glass-in"><path d="M14 10 L126 10 L112 188 Q111 194 104 194 L36 194 Q29 194 28 188 Z" /></clipPath>
        <linearGradient id="water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5ec8ff" />
          <stop offset="1" stopColor="#2b7fff" />
        </linearGradient>
      </defs>
      <g clipPath="url(#glass-in)">
        <rect x="0" y="0" width="140" height="200" fill="color-mix(in srgb, #0ba5ec 8%, transparent)" />
        <g style={{ transform: `translateY(${y}px)`, transition: "transform .9s cubic-bezier(.2,.9,.25,1.15)" }}>
          <g className="water-wave">
            <path d="M-140 0 Q-122 -7 -105 0 T-70 0 T-35 0 T0 0 T35 0 T70 0 T105 0 T140 0 T175 0 T210 0 V220 H-140 Z" fill="url(#water)" opacity=".55" />
          </g>
          <g className="water-wave slow">
            <path d="M-140 3 Q-122 -4 -105 3 T-70 3 T-35 3 T0 3 T35 3 T70 3 T105 3 T140 3 T175 3 T210 3 V220 H-140 Z" fill="url(#water)" />
          </g>
          {p > 0.05 && (
            <g fill="#fff" opacity=".6">
              <circle className="bubble" cx="50" cy="60" r="3" />
              <circle className="bubble b2" cx="85" cy="90" r="2" />
              <circle className="bubble b3" cx="68" cy="120" r="2.5" />
            </g>
          )}
        </g>
      </g>
      <path d="M14 10 L126 10 L112 188 Q111 194 104 194 L36 194 Q29 194 28 188 Z" fill="none" stroke="color-mix(in srgb, #0ba5ec 55%, var(--foreground))" strokeOpacity=".35" strokeWidth="4" strokeLinejoin="round" />
      <path d="M24 22 L34 170" stroke="#fff" strokeOpacity=".5" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

export function DrinkPanel({ types, water, caffeine, goal, limit, compact = false }: { types: T[]; water: number; caffeine: number; goal: number; limit: number; compact?: boolean }) {
  const [times, setTimes] = useState(1);
  const [, start] = useTransition();
  const [state, add] = useOptimistic({ water, caffeine }, (s, t: { w: number; c: number }) => ({ water: s.water + t.w, caffeine: s.caffeine + t.c }));
  const [last, setLast] = useState<string | null>(null);
  const pct = state.water / goal;
  const done = state.water >= goal;

  function tap(t: T) {
    const ml = Math.round(t.ml * times);
    setLast(`${t.emoji} +${ml} ml ${t.name}`);
    start(async () => {
      add({ w: Math.round((ml * t.water_pct) / 100), c: Math.round(t.caffeine_mg * times) });
      const fd = new FormData();
      fd.set("type_id", t.id);
      fd.set("times", String(times));
      await logDrink(fd);
    });
  }

  const shown = compact ? types.slice(0, 4) : types;
  return (
    <div className={cn("flex gap-5", compact ? "items-center" : "flex-col items-center sm:flex-row sm:items-center")}>
      <div className="relative flex flex-none flex-col items-center">
        <Glass pct={pct} size={compact ? 120 : 190} />
        {done && <span className="goal-pop absolute -top-2 right-0 text-2xl" aria-hidden>🎉</span>}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-3xl font-bold tabular-nums" style={{ color: "#0b8ad8" }}>
          {litres(state.water)} <span className="text-base font-medium text-muted-foreground">of {litres(goal)}</span>
        </p>
        <p className="meta" style={{ whiteSpace: "normal" }}>
          {done ? "Goal reached. Well done!" : `${litres(goal - state.water)} to go`} · ☕ {state.caffeine} mg caffeine{state.caffeine > limit ? " (over your limit)" : ""}
        </p>
        {!compact && (
          <div className="mt-3 inline-flex rounded-full border p-0.5 text-sm" role="group" aria-label="Size">
            {[0.5, 1, 1.5, 2].map((x) => (
              <button key={x} type="button" data-variant="ghost" onClick={() => setTimes(x)} className={cn("rounded-full px-3 py-1", times === x ? "bg-secondary font-semibold text-secondary-foreground" : "text-muted-foreground")}>
                {x === 0.5 ? "½" : x === 1.5 ? "1½" : x}×
              </button>
            ))}
          </div>
        )}
        <div className={cn("mt-3 grid gap-2", compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3")}>
          {shown.map((t) => (
            <button key={t.id} type="button" data-variant="outline" onClick={() => tap(t)} className="drink-btn flex items-center gap-2 rounded-xl border bg-card px-3 py-2 text-left hover:bg-muted">
              <span className="text-xl" aria-hidden>{t.emoji}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{t.name}</span>
                <span className="block text-xs text-muted-foreground">{Math.round(t.ml * times)} ml</span>
              </span>
            </button>
          ))}
        </div>
        {last && <p key={last + state.water} className="drink-toast meta mt-2">{last} added</p>}
      </div>
    </div>
  );
}
