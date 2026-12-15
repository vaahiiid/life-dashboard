"use client";

import { useEffect, useState, useTransition } from "react";
import { motion } from "motion/react";
import { Check, Loader2 } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { quickAdd } from "@/app/food/actions";
import { LIGHT_COLOUR, MEAL_LABEL, MEALS, NUTRIENTS, trafficLight } from "@/lib/food";
import { forGrams, type Product } from "@/lib/food-product";
import { cn } from "@/lib/utils";

const NUTRI_COLOURS: Record<string, string> = { a: "#038141", b: "#85bb2f", c: "#fecb02", d: "#ee8100", e: "#e63e11" };
const NOVA_TEXT: Record<number, string> = { 1: "Unprocessed", 2: "Processed ingredient", 3: "Processed", 4: "Ultra-processed" };

export function NutriScore({ grade }: { grade: string }) {
  return (
    <span className="inline-flex items-center gap-0.5 rounded-lg bg-white p-0.5 shadow-sm" title={`Nutri-Score ${grade.toUpperCase()}`}>
      {["a", "b", "c", "d", "e"].map((g) => (
        <span key={g} className={cn("flex items-center justify-center rounded-md font-bold uppercase text-white", g === grade ? "h-7 w-6 text-sm" : "h-5 w-4 text-[10px] opacity-60")} style={{ background: NUTRI_COLOURS[g] }}>{g}</span>
      ))}
    </span>
  );
}

/** Pie of where the calories come from (protein and carbs 4 kcal/g, fat 9 kcal/g). */
function EnergySplit({ p, c, f }: { p: number; c: number; f: number }) {
  const parts = [
    { v: p * 4, color: "#7a5af8", label: "Protein" },
    { v: c * 4, color: "#f79009", label: "Carbs" },
    { v: f * 9, color: "#0ba5ec", label: "Fat" },
  ];
  const total = parts.reduce((a, x) => a + x.v, 0) || 1;
  const r = 15.9;
  const C = 2 * Math.PI * r;
  let off = 0;
  return (
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 36 36" className="size-20 -rotate-90" aria-hidden>
        <circle cx="18" cy="18" r={r} fill="none" stroke="var(--muted)" strokeWidth="5" />
        {parts.map((x) => {
          const len = (x.v / total) * C;
          const el = <motion.circle key={x.label} cx="18" cy="18" r={r} fill="none" stroke={x.color} strokeWidth="5" initial={{ strokeDasharray: `0 ${C}` }} animate={{ strokeDasharray: `${Math.max(0, len - 0.6)} ${C}`, strokeDashoffset: -off }} transition={{ type: "spring", stiffness: 70, damping: 16 }} />;
          off += len;
          return el;
        })}
      </svg>
      <div className="grid gap-0.5 text-xs">
        {parts.map((x) => (
          <span key={x.label} className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: x.color }} />{x.label} {Math.round((x.v / total) * 100)}%</span>
        ))}
      </div>
    </div>
  );
}

export function ProductSheet({ product, meal, onClose, onAdded }: { product: Product | null; meal: string; onClose: () => void; onAdded?: (kcal: number, protein: number, name: string) => void }) {
  // Amount = how many × a portion ("1 medium (UK)", "1 serving", or grams). Kept as text so it can be cleared and retyped.
  const [qty, setQty] = useState("1");
  const [pi, setPi] = useState(0);
  const [m, setM] = useState(meal);
  const [pending, start] = useTransition();
  const [done, setDone] = useState(false);

  const unit = product?.drink ? "ml" : "g";
  const options = product ? [...product.portions, ...(product.source === "log" && !product.lastGrams ? [] : [{ label: unit, g: 1 }])] : [];

  useEffect(() => {
    if (!product) return;
    const opts = [...product.portions, ...(product.source === "log" && !product.lastGrams ? [] : [{ label: product.drink ? "ml" : "g", g: 1 }])];
    const lastIdx = product.lastPortion ? opts.findIndex((o) => product.lastPortion === o.label || product.lastPortion!.endsWith(`× ${o.label}`)) : -1;
    if (lastIdx >= 0 && product.lastGrams) {
      setPi(lastIdx);
      setQty(String(Math.round((product.lastGrams / opts[lastIdx].g) * 100) / 100));
    } else if (product.portions.length) {
      setPi(0);
      setQty("1");
    } else {
      setPi(opts.length - 1);
      setQty(String(product.lastGrams ?? product.servingG ?? 100));
    }
    setM(meal);
    setDone(false);
  }, [product, meal]);

  if (!product) return null;
  const p = product;
  const opt = options[Math.min(pi, options.length - 1)] ?? { label: unit, g: 1 };
  const isWeight = opt.g === 1 && (opt.label === "g" || opt.label === "ml");
  const typed = Number(qty.replace(",", "."));
  const count = Number.isFinite(typed) && typed > 0 ? typed : 0;
  const grams = Math.min(5000, Math.round(count * opt.g * 10) / 10);
  const v = forGrams(p, grams);
  const portionText = isWeight ? `${grams} ${unit}` : `${count === 1 ? "" : `${count} × `}${opt.label}`;
  function bump(d: number) {
    const step = isWeight ? (count >= 100 ? 25 : 10) : 0.5;
    const next = Math.max(0, Math.round((count + d * step) * 100) / 100);
    setQty(String(next));
  }
  const lights = (["fat_g", "sat_fat_g", "sugar_g", "salt_g"] as const).filter((k) => p.per100[k] != null);
  const missing = NUTRIENTS.filter((n) => p.per100[n.key] == null).map((n) => n.short.toLowerCase());
  // No calories on the label (creatine, water, some supplements): count them as 0 and keep the other numbers
  const noKcal = p.per100.kcal == null;
  const noNumbers = Object.values(p.per100).every((x) => x == null);

  function add() {
    if (!grams) return;
    const fd = new FormData();
    fd.set("name", [p.name, p.brand].filter(Boolean).join(" · ").slice(0, 80));
    fd.set("emoji", p.emoji ?? (p.drink ? "🥤" : p.source === "usda" ? "🍽️" : "🛒"));
    fd.set("kcal", String(v.kcal));
    for (const n of NUTRIENTS) fd.set(n.key, String(v[n.key]));
    fd.set("grams", String(grams));
    fd.set("portion", portionText.slice(0, 60));
    if (p.ref) fd.set("ref", p.ref);
    fd.set("meal", m);
    if (p.source === "off") fd.set("barcode", p.code);
    fd.set("brand", p.brand ?? "");
    fd.set("image_url", p.image ?? "");
    start(async () => {
      await quickAdd(fd);
      setDone(true);
      onAdded?.(v.kcal, v.protein_g, p.name);
      navigator.vibrate?.(30);
      setTimeout(onClose, 700);
    });
  }

  const step = (n: number) => <span className="flex size-6 flex-none items-center justify-center rounded-full bg-[#12b76a] text-xs font-bold text-white">{n}</span>;

  return (
    <Drawer open onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>
        {/* What it is */}
        <div className="flex items-center gap-3">
          <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex size-16 flex-none items-center justify-center overflow-hidden rounded-2xl border bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {p.image ? <img src={p.image} alt="" className="size-full object-contain" /> : <span className="text-3xl">{p.emoji ?? (p.drink ? "🥤" : "🛒")}</span>}
          </motion.div>
          <div className="min-w-0 flex-1">
            <DrawerTitle className="m-0 text-lg font-bold leading-tight !text-foreground">{p.name}</DrawerTitle>
            <DrawerDescription className="mt-0.5 truncate text-sm text-muted-foreground">{[p.brand, p.quantity].filter(Boolean).join(" · ") || (p.source === "usda" ? "Everyday food" : p.source === "log" ? "You've had this before" : "Found it")}</DrawerDescription>
          </div>
        </div>

        {noKcal && (
          <p className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" style={{ whiteSpace: "normal" }}>
            {noNumbers
              ? "This product has no numbers on file. You can still add it (as 0 kcal), or use \"Type it in\" with the numbers from the pack."
              : "No calories on the label, so it counts as 0 kcal. Protein and the other numbers are still added."}
          </p>
        )}

        {/* Step 1: how much */}
        <p className="mt-5 flex items-center gap-2 font-semibold">{step(1)} How much did you have?</p>
        <div className="mt-2 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
          <button type="button" data-variant="ghost" onClick={() => bump(-1)} aria-label="Less" className="flex size-12 items-center justify-center rounded-2xl border text-2xl font-semibold">−</button>
          <input
            type="text"
            inputMode="decimal"
            value={qty}
            onChange={(e) => setQty(e.target.value.replace(/[^0-9.,]/g, "").slice(0, 6))}
            onFocus={(e) => e.target.select()}
            placeholder="0"
            aria-label={isWeight ? `Amount in ${unit}` : `How many: ${opt.label}`}
            className="!h-12 w-full text-center !text-2xl font-bold tabular-nums"
          />
          <button type="button" data-variant="ghost" onClick={() => bump(1)} aria-label="More" className="flex size-12 items-center justify-center rounded-2xl border text-2xl font-semibold">+</button>
        </div>
        <div className="no-scrollbar -mx-5 mt-2 flex gap-1.5 overflow-x-auto px-5 pb-1">
          {options.map((o, i) => {
            const on = i === pi;
            const w = o.g === 1 && (o.label === "g" || o.label === "ml");
            return (
              <button key={o.label + i} type="button" data-variant="ghost"
                onClick={() => { setPi(i); if (w && !isWeight) setQty(String(grams || 100)); else if (!w && isWeight) setQty("1"); }}
                className={cn("flex-none rounded-full border px-3 py-1.5 text-sm", on && "border-[#12b76a] bg-[#12b76a] font-semibold text-white")}>
                {w ? (o.label === "ml" ? "millilitres" : "grams") : o.label}{!w && !(p.source === "log" && !p.lastGrams) && <span className={cn("ml-1 text-xs", on ? "text-white/80" : "text-muted-foreground")}>{Math.round(o.g)}{unit}</span>}
              </button>
            );
          })}
        </div>
        {!isWeight && grams > 0 && !(p.source === "log" && !p.lastGrams) && <p className="mt-1 text-center text-xs text-muted-foreground">= {grams} {unit}</p>}

        {/* What you get */}
        <div className="mt-4 rounded-2xl p-4" style={{ background: "color-mix(in srgb, #12b76a 8%, transparent)" }}>
          <p className="text-xs font-medium text-muted-foreground">{grams ? `In ${grams}${unit} you get` : "Type an amount to see the numbers"}</p>
          <div className="mt-2 grid grid-cols-4 gap-2 text-center">
            {[
              { label: "Calories", v: `${v.kcal}`, unit: "kcal", color: "#12a26b" },
              { label: "Protein", v: `${v.protein_g}`, unit: "g", color: "#7a5af8" },
              { label: "Carbs", v: `${v.carbs_g}`, unit: "g", color: "#f79009" },
              { label: "Fat", v: `${v.fat_g}`, unit: "g", color: "#0ba5ec" },
            ].map((x) => (
              <div key={x.label}>
                <motion.p key={x.v} initial={{ y: -4, opacity: 0.4 }} animate={{ y: 0, opacity: 1 }} className="text-xl font-bold tabular-nums" style={{ color: x.color }}>{x.v}<span className="text-xs font-medium"> {x.unit}</span></motion.p>
                <p className="text-xs text-muted-foreground">{x.label}</p>
              </div>
            ))}
          </div>
          {lights.length > 0 && grams > 0 && (
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {lights.map((k) => {
                const light = trafficLight(k, p.per100[k] ?? 0, p.drink);
                const n = NUTRIENTS.find((x) => x.key === k)!;
                return (
                  <span key={k} className="rounded-full px-2 py-0.5 text-xs font-medium" style={{ background: `color-mix(in srgb, ${LIGHT_COLOUR[light]} 18%, transparent)`, color: light === "medium" ? "#b54708" : LIGHT_COLOUR[light] }}>
                    {n.short} {v[k]}g · {light}
                  </span>
                );
              })}
            </div>
          )}
        </div>

        {/* Step 2: which meal */}
        <p className="mt-5 flex items-center gap-2 font-semibold">{step(2)} Which meal?</p>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {MEALS.map((x) => (
            <button key={x} type="button" data-variant="ghost" onClick={() => setM(x)} className={cn("rounded-xl border py-2 text-sm", m === x ? "border-[#12b76a] bg-[#12b76a] font-semibold text-white" : "")}>{MEAL_LABEL[x]}</button>
          ))}
        </div>


        {/* Everything else, folded away */}
        <details className="mt-4 rounded-2xl border p-3 text-sm">
          <summary className="cursor-pointer font-semibold">{p.source === "off" ? "Full nutrition label, Nutri-Score and allergens" : "Full nutrition"}</summary>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {p.nutriscore && <NutriScore grade={p.nutriscore} />}
            {p.nova && <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", p.nova === 4 ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700")}>{NOVA_TEXT[p.nova]}</span>}
          </div>
          <div className="mt-3"><EnergySplit p={v.protein_g} c={v.carbs_g} f={v.fat_g} /></div>
          <table className="mt-3 w-full text-sm">
            <thead><tr className="text-xs text-muted-foreground"><th className="text-left font-medium">Per</th><th className="text-right font-medium">100{unit}</th><th className="text-right font-medium">{grams || 0}{unit}</th><th className="text-right font-medium">RI*</th></tr></thead>
            <tbody>
              <tr className="border-t"><td>Energy</td><td className="text-right tabular-nums">{p.per100.kcal ?? "–"} kcal</td><td className="text-right font-semibold tabular-nums">{v.kcal} kcal</td><td className="text-right tabular-nums text-muted-foreground">{Math.round((v.kcal / 2000) * 100)}%</td></tr>
              {NUTRIENTS.map((n) => (
                <tr key={n.key} className="border-t">
                  <td className={n.label.startsWith("of which") ? "pl-3 text-muted-foreground" : ""}>{n.label}</td>
                  <td className="text-right tabular-nums">{p.per100[n.key] != null ? `${p.per100[n.key]}g` : "–"}</td>
                  <td className="text-right font-semibold tabular-nums">{p.per100[n.key] != null ? `${v[n.key]}g` : "–"}</td>
                  <td className="text-right tabular-nums text-muted-foreground">{p.per100[n.key] != null ? `${Math.round((v[n.key] / n.ri) * 100)}%` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-xs text-muted-foreground" style={{ whiteSpace: "normal" }}>*Share of the UK daily reference intake. {missing.length > 0 && `Not on file: ${missing.join(", ")}.`}</p>
          {p.allergens.length > 0 && <p className="mt-2"><strong>Contains:</strong> {p.allergens.join(", ")}</p>}
          {p.traces.length > 0 && <p className="mt-1 text-muted-foreground">May contain: {p.traces.join(", ")}</p>}
          {p.ingredients && <p className="mt-2 text-muted-foreground" style={{ whiteSpace: "normal" }}>{p.ingredients}</p>}
          <p className="mt-2 text-xs text-muted-foreground">{p.source === "usda" ? "Data from USDA FoodData Central (SR Legacy). Values are averages." : p.source === "off" ? "Data from Open Food Facts. Check the pack when it matters." : "From what you logged before."}</p>
        </details>

        {/* Always visible */}
        <div className="sheet-footer -mx-5 mt-4 bg-card px-5 pt-3">
          <motion.button
            type="button"
            data-variant="hero"
            onClick={add}
            disabled={pending || done || !grams}
            whileTap={{ scale: 0.97 }}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-lg font-semibold text-white shadow-lg disabled:opacity-50"
            style={{ background: done ? "#12b76a" : "linear-gradient(135deg,#12b76a,#465fff)" }}
          >
            {done ? <><Check className="size-5" /> Added to {MEAL_LABEL[m]}</> : pending ? <Loader2 className="size-5 animate-spin" /> : !grams ? "Type an amount first" : <>Add to {MEAL_LABEL[m]} · {v.kcal} kcal</>}
          </motion.button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
