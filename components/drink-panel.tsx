"use client";

import { useEffect, useOptimistic, useState, useTransition } from "react";
import { logDrink } from "@/app/drinks/actions";
import { drinkAmounts, type DrinkSize, type DrinkType } from "@/lib/drinks";
import { cn } from "@/lib/utils";

type T = Pick<DrinkType, "id" | "name" | "emoji" | "ml" | "water_pct" | "caffeine_per_100ml" | "kcal_per_100ml" | "decaf_option" | "decaf_per_100ml">;

function litres(ml: number) {
  return ml >= 1000 ? `${Number((ml / 1000).toFixed(2))} L` : `${ml} ml`;
}

/** A glass that fills up as you drink. */
export function Glass({ pct, size = 150 }: { pct: number; size?: number }) {
  const p = Math.max(0, Math.min(1, pct));
  const top = 14, bottom = 186; // inside of the glass
  const y = p === 0 ? bottom + 10 : bottom - (bottom - top) * p;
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

export function DrinkPanel({ types, sizes = [], water, caffeine, goal, limit, compact = false }: { types: T[]; sizes?: DrinkSize[]; water: number; caffeine: number; goal: number; limit: number; compact?: boolean }) {
  // Size: "usual" (each drink's own size), a cup or bottle, or a typed amount.
  const [pick, setPick] = useState<string>("usual");
  const [custom, setCustom] = useState("");
  const [unit, setUnit] = useState<"ml" | "l">("ml");
  const [decaf, setDecaf] = useState(false);
  const [, start] = useTransition();
  const [state, add] = useOptimistic({ water, caffeine }, (s, t: { w: number; c: number }) => ({ water: s.water + t.w, caffeine: s.caffeine + t.c }));
  const [last, setLast] = useState<string | null>(null);
  const pct = state.water / goal;
  const done = state.water >= goal;

  // Remember the last cup you used on this phone.
  useEffect(() => {
    const saved = localStorage.getItem("drink-size");
    if (saved && (saved === "usual" || saved === "custom" || sizes.some((z) => z.id === saved))) setPick(saved);
    setCustom(localStorage.getItem("drink-custom") ?? "");
    setUnit(localStorage.getItem("drink-unit") === "l" ? "l" : "ml");
  }, [sizes]);
  function choose(id: string) {
    setPick(id);
    localStorage.setItem("drink-size", id);
  }

  const customMl = (() => {
    const n = Number(custom.replace(",", "."));
    return Number.isFinite(n) && n > 0 ? Math.min(5000, Math.round(unit === "l" ? n * 1000 : n)) : 0;
  })();
  const chosen = sizes.find((z) => z.id === pick);
  const mlFor = (t: T) => (compact || pick === "usual" ? t.ml : pick === "custom" ? customMl || t.ml : chosen?.ml ?? t.ml);

  function tap(t: T) {
    const ml = mlFor(t);
    const dc = decaf && t.decaf_option;
    const a = drinkAmounts(t, ml, dc);
    setLast(`${t.emoji} +${litres(ml)} ${t.name}${dc ? " (decaf)" : ""}`);
    start(async () => {
      add({ w: a.water_ml, c: a.caffeine_mg });
      const fd = new FormData();
      fd.set("type_id", t.id);
      fd.set("ml", String(ml));
      if (dc) fd.set("decaf", "1");
      await logDrink(fd);
    });
  }

  const shown = compact ? types.slice(0, 4) : types;
  const chip = (on: boolean) => cn("rounded-full border px-3 py-1 text-sm transition", on ? "border-[#0ba5ec] bg-[#0ba5ec] font-semibold text-white" : "bg-card text-muted-foreground hover:bg-muted");
  return (
    <div className={cn("flex gap-5", compact ? "items-center" : "flex-col items-center sm:flex-row sm:items-start")}>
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
          <>
            <p className="mt-3 mb-1 text-xs font-medium text-muted-foreground">1. Cup or bottle</p>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Cup or bottle">
              <button type="button" data-variant="ghost" onClick={() => choose("usual")} className={chip(pick === "usual")}>Usual size</button>
              {sizes.map((z) => (
                <button key={z.id} type="button" data-variant="ghost" onClick={() => choose(z.id)} className={chip(pick === z.id)}>
                  {z.emoji} {z.name} · {litres(z.ml)}
                </button>
              ))}
              <button type="button" data-variant="ghost" onClick={() => choose("custom")} className={chip(pick === "custom")}>✏️ Type amount</button>
            </div>
            {pick === "custom" && (
              <div className="mt-2 flex items-center gap-2">
                <input
                  inputMode="decimal"
                  value={custom}
                  onChange={(e) => {
                    setCustom(e.target.value);
                    localStorage.setItem("drink-custom", e.target.value);
                  }}
                  placeholder={unit === "l" ? "e.g. 1.5" : "e.g. 450"}
                  aria-label="Amount"
                  style={{ width: 110 }}
                />
                <select
                  value={unit}
                  onChange={(e) => {
                    const u = e.target.value === "l" ? "l" : "ml";
                    setUnit(u);
                    localStorage.setItem("drink-unit", u);
                  }}
                  aria-label="Unit"
                  style={{ width: 80 }}
                >
                  <option value="ml">ml</option>
                  <option value="l">litres</option>
                </select>
                {!customMl && <span className="meta">type an amount</span>}
              </div>
            )}
            <p className="mt-3 mb-1 text-xs font-medium text-muted-foreground">2. Tap the drink</p>
            <label className="mb-2 inline-flex cursor-pointer items-center gap-2 text-sm" style={{ display: "inline-flex", flexDirection: "row" }}>
              <input type="checkbox" checked={decaf} onChange={(e) => setDecaf(e.target.checked)} />
              Decaf (coffee and tea)
            </label>
          </>
        )}
        <div className={cn("grid gap-2", compact ? "mt-3 grid-cols-2" : "grid-cols-2 sm:grid-cols-3")}>
          {shown.map((t) => {
            const ml = mlFor(t);
            const a = drinkAmounts(t, ml, decaf && t.decaf_option);
            return (
              <button key={t.id} type="button" data-variant="outline" onClick={() => tap(t)} className="drink-btn flex items-center gap-2 rounded-xl border bg-card px-3 py-2 text-left hover:bg-muted">
                <span className="text-xl" aria-hidden>{t.emoji}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{t.name}{decaf && t.decaf_option && !compact ? " (decaf)" : ""}</span>
                  <span className="block text-xs text-muted-foreground">{litres(ml)}{a.caffeine_mg ? ` · ${a.caffeine_mg} mg` : ""}</span>
                </span>
              </button>
            );
          })}
        </div>
        {last && <p key={last + state.water} className="drink-toast meta mt-2">{last} added</p>}
      </div>
    </div>
  );
}
