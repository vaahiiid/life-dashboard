"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { Coffee, Droplets, Flame, Plus, RotateCcw, Undo2, Zap } from "lucide-react";
import { deleteLog, logDrink } from "@/app/drinks/actions";
import { drinkAmounts, type DrinkSize, type DrinkType, type RecentDrink } from "@/lib/drinks";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { Counter, HeroBottle } from "./hero-bottle";
import { Vessel } from "./vessels";
import { drinkColor, vesselKind } from "@/lib/drink-visuals";

type T = Pick<DrinkType, "id" | "name" | "emoji" | "ml" | "water_pct" | "caffeine_per_100ml" | "kcal_per_100ml" | "decaf_option" | "decaf_per_100ml">;

export function litres(ml: number) {
  return ml >= 1000 ? `${Number((ml / 1000).toFixed(2))} L` : `${Math.round(ml)} ml`;
}

/** Tap feedback on phones that support it. */
function buzz() {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(12);
}

export function DrinkTracker({
  types,
  sizes,
  recent,
  water,
  caffeine,
  kcal,
  goal,
  limit,
  compact = false,
}: {
  types: T[];
  sizes: DrinkSize[];
  recent: RecentDrink[];
  water: number;
  caffeine: number;
  kcal: number;
  goal: number;
  limit: number;
  compact?: boolean;
}) {
  const [, start] = useTransition();
  const [totals, addTotals] = useOptimistic({ water, caffeine, kcal }, (s, a: { w: number; c: number; k: number }) => ({ water: s.water + a.w, caffeine: s.caffeine + a.c, kcal: s.kcal + a.k }));
  const [pour, setPour] = useState<{ key: number; color: string } | null>(null);
  const [toast, setToast] = useState<{ key: number; text: string; id: string | null; undone?: boolean } | null>(null);
  const [sheet, setSheet] = useState<T | null>(null);
  const pct = totals.water / goal;
  const wasDone = useRef(water >= goal);

  // Celebrate once when the goal is reached.
  useEffect(() => {
    if (totals.water >= goal && !wasDone.current) {
      wasDone.current = true;
      import("canvas-confetti").then(({ default: confetti }) => {
        confetti({ particleCount: 140, spread: 80, origin: { y: 0.35 }, colors: ["#38bdf8", "#2563eb", "#22c55e", "#facc15", "#ec4899"] });
      });
    }
  }, [totals.water, goal]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  function log(t: T, ml: number, decaf: boolean) {
    const dc = decaf && t.decaf_option;
    const a = drinkAmounts(t, ml, dc);
    buzz();
    setPour({ key: Date.now(), color: drinkColor(t.name) });
    const key = Date.now();
    setToast({ key, text: `${t.emoji} ${litres(ml)} ${t.name}${dc ? " (decaf)" : ""}`, id: null });
    start(async () => {
      addTotals({ w: a.water_ml, c: a.caffeine_mg, k: a.kcal });
      const fd = new FormData();
      fd.set("type_id", t.id);
      fd.set("ml", String(ml));
      if (dc) fd.set("decaf", "1");
      const id = await logDrink(fd);
      setToast((cur) => (cur && cur.key === key ? { ...cur, id } : cur));
    });
  }

  function undo() {
    if (!toast?.id) return;
    const id = toast.id;
    setToast({ ...toast, undone: true, text: "Removed" });
    start(async () => {
      const fd = new FormData();
      fd.set("id", id);
      await deleteLog(fd);
    });
  }

  const byId = useMemo(() => new Map(types.map((t) => [t.id, t])), [types]);
  const again = recent.filter((r) => byId.has(r.type_id)).slice(0, compact ? 3 : 4);
  const shown = compact ? types.slice(0, 4) : types;
  const capPct = limit ? Math.min(1, totals.caffeine / limit) : 0;
  const over = totals.caffeine > limit;

  return (
    <div className="relative">
      <div className={cn("grid items-center gap-6", compact ? "grid-cols-[auto_1fr] gap-4" : "md:grid-cols-[auto_1fr]")}>
        <div className="relative mx-auto text-foreground">
          <div className="absolute inset-0 -z-10 rounded-full opacity-60 blur-3xl" style={{ background: "radial-gradient(circle, #38bdf855, transparent 70%)" }} />
          <div className={compact ? "" : "[&>svg]:h-[220px] [&>svg]:w-auto md:[&>svg]:h-[280px]"}><HeroBottle pct={pct} pour={pour} height={compact ? 150 : 280} /></div>
          <AnimatePresence>
            {pct >= 1 && (
              <motion.span initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} className="absolute -right-2 -top-2 text-3xl" aria-hidden>
                🎉
              </motion.span>
            )}
          </AnimatePresence>
        </div>

        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Water today</p>
          <p className={cn("font-extrabold tabular-nums leading-none tracking-tight", compact ? "text-4xl" : "text-6xl")} style={{ backgroundImage: "linear-gradient(135deg,#0ea5e9,#2563eb)", WebkitBackgroundClip: "text", color: "transparent" }}>
            <Counter value={totals.water} format={(v) => litres(v)} />
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            of {litres(goal)} · <strong className="text-foreground">{Math.min(999, Math.round(pct * 100))}%</strong>
            {pct < 1 ? ` · ${litres(goal - totals.water)} to go` : " · goal reached 💪"}
          </p>

          <div className={cn("mt-4 grid gap-3", compact ? "grid-cols-1" : "grid-cols-2 sm:max-w-md")}>
            <div className="rounded-2xl border bg-background/60 p-3">
              <div className="flex items-center gap-1 text-xs text-muted-foreground"><Zap className="size-3.5" /> Caffeine</div>
              <p className="mt-1 text-xl font-bold tabular-nums" style={{ color: over ? "#dc2626" : undefined }}>
                <Counter value={totals.caffeine} format={(v) => `${Math.round(v)}`} />
                <span className="text-sm font-medium text-muted-foreground"> / {limit} mg</span>
              </p>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                <motion.div className="h-full rounded-full" initial={false} animate={{ width: `${capPct * 100}%` }} transition={{ type: "spring", stiffness: 80, damping: 15 }} style={{ background: over ? "#dc2626" : "linear-gradient(90deg,#f59e0b,#b45309)" }} />
              </div>
            </div>
            {!compact && (
              <div className="rounded-2xl border bg-background/60 p-3">
                <div className="flex items-center gap-1 text-xs text-muted-foreground"><Flame className="size-3.5" /> From drinks</div>
                <p className="mt-1 text-xl font-bold tabular-nums"><Counter value={totals.kcal} format={(v) => `${Math.round(v)} kcal`} /></p>
                <p className="mt-1 text-xs text-muted-foreground">counted in Calories</p>
              </div>
            )}
          </div>

          {again.length > 0 && (
            <div className="mt-4">
              <p className="mb-1.5 flex items-center gap-1 text-xs font-medium text-muted-foreground"><RotateCcw className="size-3.5" /> Again</p>
              <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                {again.map((r) => {
                  const t = byId.get(r.type_id)!;
                  return (
                    <motion.button
                      key={`${r.type_id}${r.ml}${r.decaf}`}
                      type="button"
                      data-variant="chip"
                      whileTap={{ scale: 0.92 }}
                      onClick={() => log(t, r.ml, r.decaf)}
                      className="flex shrink-0 items-center gap-2 rounded-full border bg-card py-1 pl-1.5 pr-3 text-sm shadow-xs hover:bg-muted"
                    >
                      <span className="flex size-8 items-end justify-center rounded-full" style={{ background: `color-mix(in srgb, ${drinkColor(t.name)} 14%, transparent)` }}>
                        <Vessel kind={vesselKind("", r.ml)} color={drinkColor(t.name)} size={26} animate={false} />
                      </span>
                      <span className="font-medium">{t.name}{r.decaf ? " decaf" : ""}</span>
                      <span className="text-muted-foreground">{litres(r.ml)}</span>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="mt-6">
        {!compact && <p className="mb-2 text-sm font-semibold">What are you drinking?</p>}
        <div className={cn("grid gap-3", compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4")}>
          {shown.map((t, i) => {
            const color = drinkColor(t.name);
            const a = drinkAmounts(t, t.ml, false);
            return (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i, 8) * 0.04 }}
                whileHover={{ y: -3 }}
                className="group relative overflow-hidden rounded-2xl border"
                style={{ background: `linear-gradient(160deg, color-mix(in srgb, ${color} 16%, var(--card)), var(--card) 70%)` }}
              >
                <button type="button" data-variant="card" onClick={() => setSheet(t)} className="flex w-full flex-col items-start gap-1 p-3 text-left">
                  <span className="flex h-14 w-12 items-end justify-start">
                    <Vessel kind={vesselKind("", t.ml)} color={color} size={compact ? 46 : 54} />
                  </span>
                  <span className="block w-full truncate font-semibold">{t.name}</span>
                  <span className="block text-xs text-muted-foreground">{litres(t.ml)}{a.caffeine_mg ? ` · ${a.caffeine_mg} mg caffeine` : ""}</span>
                </button>
                <motion.button
                  type="button"
                  data-variant="icon"
                  whileTap={{ scale: 0.85, rotate: 90 }}
                  onClick={() => log(t, t.ml, false)}
                  aria-label={`Add ${litres(t.ml)} ${t.name}`}
                  className="absolute right-2.5 top-2.5 flex size-10 items-center justify-center rounded-full text-white shadow-md"
                  style={{ background: color === "#efe9df" ? "#a8a29e" : color }}
                >
                  <Plus className="size-5" />
                </motion.button>
              </motion.div>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Tap <strong>+</strong> for your usual size, or tap the drink to pick a cup, bottle or any amount.</p>
      </div>

      {/* Confirmation with Undo */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.key}
            initial={{ y: 40, opacity: 0, scale: 0.95 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 40, opacity: 0 }}
            className="fixed inset-x-0 bottom-24 z-40 mx-auto flex w-fit max-w-[92vw] items-center gap-3 rounded-full bg-foreground px-4 py-2.5 text-sm text-background shadow-xl md:bottom-8"
          >
            <Droplets className="size-4 text-sky-300" />
            <span>{toast.undone ? "Removed" : `${toast.text} added`}</span>
            {!toast.undone && toast.id && (
              <button type="button" data-variant="link" onClick={undo} className="flex items-center gap-1 font-semibold text-sky-300">
                <Undo2 className="size-4" /> Undo
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <PourSheet
        type={sheet}
        sizes={sizes}
        onClose={() => setSheet(null)}
        onAdd={(t, ml, decaf) => {
          setSheet(null);
          setTimeout(() => log(t, ml, decaf), 250);
        }}
      />
    </div>
  );
}

/** The sheet that slides up: pick a cup or bottle, or slide to any amount, decaf, then add. */
function PourSheet({ type, sizes, onClose, onAdd }: { type: T | null; sizes: DrinkSize[]; onClose: () => void; onAdd: (t: T, ml: number, decaf: boolean) => void }) {
  const [ml, setMl] = useState(250);
  const [decaf, setDecaf] = useState(false);
  const [typed, setTyped] = useState("");
  const [unit, setUnit] = useState<"ml" | "l">("ml");
  const last = useRef<T | null>(null);
  if (type) last.current = type;
  const t = type ?? last.current;

  useEffect(() => {
    if (!type) return;
    const saved = Number(localStorage.getItem(`drink-ml-${type.id}`));
    setMl(saved > 0 ? saved : type.ml);
    setDecaf(localStorage.getItem(`drink-decaf-${type.id}`) === "1");
    setTyped("");
  }, [type]);

  if (!t) return null;
  const color = drinkColor(t.name);
  const a = drinkAmounts(t, ml, decaf);
  const max = Math.max(1500, ml);
  const matching = sizes.find((z) => z.ml === ml);

  function setAmount(v: number) {
    setMl(Math.max(5, Math.min(5000, Math.round(v))));
  }

  return (
    <Drawer open={!!type} onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>
        <div className="flex items-center gap-4">
          <motion.div key={ml} initial={{ scale: 0.9 }} animate={{ scale: 1 }} className="flex h-24 w-20 items-end justify-center">
            <Vessel kind={vesselKind(matching?.name ?? "", ml)} color={color} size={88} />
          </motion.div>
          <div className="min-w-0">
            <DrawerTitle className="m-0 text-2xl font-bold !text-foreground">{t.emoji} {t.name}{decaf && t.decaf_option ? " (decaf)" : ""}</DrawerTitle>
            <DrawerDescription className="text-sm text-muted-foreground">Pick your cup or bottle, or slide to any amount.</DrawerDescription>
          </div>
        </div>

        <div className="no-scrollbar -mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-2">
          {sizes.map((z) => {
            const on = z.ml === ml;
            return (
              <motion.button
                key={z.id}
                type="button"
                data-variant="vessel"
                whileTap={{ scale: 0.93 }}
                onClick={() => {
                  setAmount(z.ml);
                  setTyped("");
                }}
                className={cn("relative flex w-[84px] shrink-0 flex-col items-center justify-end gap-1 rounded-2xl border p-2 pt-3 text-center transition-colors", on ? "border-transparent" : "bg-card hover:bg-muted")}
              >
                {on && <motion.span layoutId="vessel-on" className="absolute inset-0 rounded-2xl" style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, boxShadow: `inset 0 0 0 2px ${color}` }} transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
                <span className="relative flex h-16 items-end">
                  <Vessel kind={vesselKind(z.name, z.ml)} color={color} size={60} scaleBySize ml={z.ml} fill={on ? 0.8 : 0.55} />
                </span>
                <span className="relative text-[11px] font-medium leading-tight">{z.name}</span>
                <span className="relative text-[11px] text-muted-foreground">{litres(z.ml)}</span>
              </motion.button>
            );
          })}
        </div>

        <div className="mt-3 rounded-2xl border p-4">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-muted-foreground">Amount</span>
            <span className="text-3xl font-extrabold tabular-nums" style={{ color: color === "#efe9df" ? undefined : color }}>
              <Counter value={ml} format={(v) => litres(v)} />
            </span>
          </div>
          <Slider value={[Math.min(ml, max)]} min={10} max={max} step={10} onValueChange={(v) => setAmount(v[0])} color={color === "#efe9df" ? "#a8a29e" : color} className="mt-2" />
          <div className="mt-2 flex items-center gap-2">
            <input
              inputMode="decimal"
              placeholder={unit === "l" ? "Type litres, e.g. 1.5" : "Type ml, e.g. 450"}
              value={typed}
              onChange={(e) => {
                setTyped(e.target.value);
                const n = Number(e.target.value.replace(",", "."));
                if (Number.isFinite(n) && n > 0) setAmount(unit === "l" ? n * 1000 : n);
              }}
              className="flex-1"
              aria-label="Type an amount"
            />
            <div className="flex rounded-full border p-0.5 text-sm" role="group" aria-label="Unit">
              {(["ml", "l"] as const).map((u) => (
                <button key={u} type="button" data-variant="seg" onClick={() => setUnit(u)} className={cn("rounded-full px-3 py-1", unit === u ? "bg-foreground text-background" : "text-muted-foreground")}>
                  {u === "ml" ? "ml" : "L"}
                </button>
              ))}
            </div>
          </div>
        </div>

        {t.decaf_option && (
          <label className="mt-3 flex cursor-pointer items-center justify-between rounded-2xl border p-4" style={{ display: "flex", flexDirection: "row" }}>
            <span className="flex items-center gap-2">
              <Coffee className="size-5 text-muted-foreground" />
              <span>
                <span className="block font-medium text-foreground">Decaf</span>
                <span className="block text-xs text-muted-foreground">About {Number(t.decaf_per_100ml)} mg per 100 ml instead of {Number(t.caffeine_per_100ml)}</span>
              </span>
            </span>
            <Switch checked={decaf} onCheckedChange={setDecaf} />
          </label>
        )}

        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          {[
            { k: "Water", v: litres(a.water_ml), icon: <Droplets className="mx-auto size-4 text-sky-500" /> },
            { k: "Caffeine", v: `${a.caffeine_mg} mg`, icon: <Zap className="mx-auto size-4 text-amber-500" /> },
            { k: "Calories", v: `${a.kcal} kcal`, icon: <Flame className="mx-auto size-4 text-orange-500" /> },
          ].map((x) => (
            <div key={x.k} className="rounded-2xl bg-muted/60 p-2.5">
              {x.icon}
              <motion.p key={x.v} initial={{ y: -6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mt-1 font-bold tabular-nums">{x.v}</motion.p>
              <p className="text-[11px] text-muted-foreground">{x.k}</p>
            </div>
          ))}
        </div>

        <motion.button
          type="button"
          data-variant="cta"
          whileTap={{ scale: 0.97 }}
          onClick={() => {
            localStorage.setItem(`drink-ml-${t.id}`, String(ml));
            localStorage.setItem(`drink-decaf-${t.id}`, decaf ? "1" : "0");
            onAdd(t, ml, decaf);
          }}
          className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-lg font-semibold text-white shadow-lg"
          style={{ background: `linear-gradient(135deg, ${color === "#efe9df" ? "#a8a29e" : color}, #2563eb)` }}
        >
          <Plus className="size-5" /> Add {litres(ml)}
        </motion.button>
      </DrawerContent>
    </Drawer>
  );
}
