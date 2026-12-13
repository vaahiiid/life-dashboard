"use client";

import { useEffect, useState, useTransition } from "react";
import { motion } from "motion/react";
import { Check, Loader2 } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Counter } from "@/components/drinks/hero-bottle";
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

export function ProductSheet({ product, meal, onClose }: { product: Product | null; meal: string; onClose: () => void }) {
  const [grams, setGrams] = useState(100);
  const [m, setM] = useState(meal);
  const [save, setSave] = useState(true);
  const [pending, start] = useTransition();
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!product) return;
    setGrams(product.servingG ?? 100);
    setM(meal);
    setDone(false);
  }, [product, meal]);

  if (!product) return null;
  const p = product;
  const unit = p.drink ? "ml" : "g";
  const v = forGrams(p, grams);
  const chips = [
    ...(p.servingG ? [{ g: p.servingG, label: `1 serving · ${p.servingG}${unit}` }] : []),
    ...(p.servingG ? [{ g: p.servingG * 2, label: "2 servings" }] : []),
    { g: 100, label: `100${unit}` },
    ...(!p.servingG ? [{ g: 30, label: `30${unit}` }, { g: 50, label: `50${unit}` }, { g: 200, label: `200${unit}` }] : []),
  ];
  const lights = (["fat_g", "sat_fat_g", "sugar_g", "salt_g"] as const).filter((k) => p.per100[k] != null);
  const missing = NUTRIENTS.filter((n) => p.per100[n.key] == null).map((n) => n.short.toLowerCase());

  function add() {
    const fd = new FormData();
    fd.set("name", [p.name, p.brand].filter(Boolean).join(" · ").slice(0, 80));
    fd.set("emoji", p.drink ? "🥤" : "🛒");
    fd.set("kcal", String(v.kcal));
    for (const n of NUTRIENTS) fd.set(n.key, String(v[n.key]));
    fd.set("grams", String(grams));
    fd.set("portion", p.servingG === grams && p.servingLabel ? p.servingLabel.slice(0, 40) : `${grams} ${unit}`);
    fd.set("meal", m);
    fd.set("barcode", p.code);
    fd.set("brand", p.brand ?? "");
    fd.set("image_url", p.image ?? "");
    if (save) fd.set("save", "on");
    start(async () => {
      await quickAdd(fd);
      setDone(true);
      navigator.vibrate?.(30);
      setTimeout(onClose, 700);
    });
  }

  return (
    <Drawer open onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>
        <div className="flex gap-4">
          <motion.div initial={{ scale: 0.8, rotate: -6, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} className="flex size-24 flex-none items-center justify-center overflow-hidden rounded-2xl border bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {p.image ? <img src={p.image} alt="" className="size-full object-contain" /> : <span className="text-4xl">{p.drink ? "🥤" : "🛒"}</span>}
          </motion.div>
          <div className="min-w-0 flex-1">
            <DrawerTitle className="m-0 text-xl font-bold leading-tight !text-foreground">{p.name}</DrawerTitle>
            <DrawerDescription className="mt-0.5 text-sm text-muted-foreground">{[p.brand, p.quantity].filter(Boolean).join(" · ") || "From Open Food Facts"}</DrawerDescription>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {p.nutriscore && <NutriScore grade={p.nutriscore} />}
              {p.nova && <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", p.nova === 4 ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700")}>{NOVA_TEXT[p.nova]}</span>}
            </div>
          </div>
        </div>

        {lights.length > 0 && (
          <div className="mt-4 grid grid-cols-4 gap-2">
            {lights.map((k) => {
              const light = trafficLight(k, p.per100[k] ?? 0, p.drink);
              const n = NUTRIENTS.find((x) => x.key === k)!;
              return (
                <div key={k} className="rounded-xl p-2 text-center" style={{ background: `color-mix(in srgb, ${LIGHT_COLOUR[light]} 16%, transparent)`, boxShadow: `inset 0 0 0 1.5px ${LIGHT_COLOUR[light]}` }}>
                  <p className="text-[11px] font-medium">{n.short}</p>
                  <p className="text-sm font-bold tabular-nums">{v[k]}g</p>
                  <p className="text-[10px] font-semibold uppercase" style={{ color: LIGHT_COLOUR[light] }}>{light}</p>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-4 rounded-2xl border p-4">
          <div className="flex items-end justify-between">
            <p className="text-4xl font-bold tabular-nums" style={{ color: "#12a26b" }}><Counter value={v.kcal} format={(x) => `${Math.round(x)}`} /> <span className="text-base font-medium text-muted-foreground">kcal</span></p>
            <p className="text-lg font-semibold tabular-nums">{grams} {unit}</p>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {chips.map((c) => (
              <button key={c.label} type="button" data-variant="ghost" onClick={() => setGrams(Math.round(c.g * 10) / 10)} className={cn("relative rounded-full border px-3 py-1.5 text-sm", grams === c.g && "border-transparent font-semibold")}>
                {grams === c.g && <motion.span layoutId="portion-on" className="absolute inset-0 rounded-full" style={{ background: "color-mix(in srgb, #12b76a 18%, transparent)", boxShadow: "inset 0 0 0 2px #12b76a" }} />}
                <span className="relative">{c.label}</span>
              </button>
            ))}
          </div>
          <Slider className="mt-3" color="#12b76a" min={5} max={Math.max(500, (p.servingG ?? 0) * 3)} step={5} value={[grams]} onValueChange={([x]) => setGrams(x)} />
          <label className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">Or type it
            <input type="number" inputMode="decimal" min={1} value={grams} onChange={(e) => setGrams(Math.max(1, Number(e.target.value) || 1))} className="!w-24" /> {unit}
          </label>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-[auto_1fr]">
          <EnergySplit p={v.protein_g} c={v.carbs_g} f={v.fat_g} />
          <table className="w-full text-sm">
            <thead><tr className="text-xs text-muted-foreground"><th className="text-left font-medium">Nutrition</th><th className="text-right font-medium">per 100{unit}</th><th className="text-right font-medium">yours</th><th className="text-right font-medium">RI*</th></tr></thead>
            <tbody>
              <tr className="border-t"><td>Energy</td><td className="text-right tabular-nums">{p.per100.kcal ?? "–"} kcal</td><td className="text-right font-semibold tabular-nums">{v.kcal} kcal</td><td className="text-right tabular-nums text-muted-foreground">{Math.round((v.kcal / 2000) * 100)}%</td></tr>
              {NUTRIENTS.map((n) => (
                <tr key={n.key} className="border-t">
                  <td className={n.label.startsWith("of which") ? "pl-3 text-muted-foreground" : ""}><span className="mr-1.5 inline-block size-2 rounded-full" style={{ background: n.color }} />{n.label}</td>
                  <td className="text-right tabular-nums">{p.per100[n.key] ?? "–"}{p.per100[n.key] != null ? "g" : ""}</td>
                  <td className="text-right font-semibold tabular-nums">{p.per100[n.key] != null ? `${v[n.key]}g` : "–"}</td>
                  <td className="text-right tabular-nums text-muted-foreground">{p.per100[n.key] != null ? `${Math.round((v[n.key] / n.ri) * 100)}%` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-1 text-xs text-muted-foreground" style={{ whiteSpace: "normal" }}>*RI is the UK reference intake for an average adult (2000 kcal). {missing.length > 0 && `Not on file for this product: ${missing.join(", ")}.`}</p>

        {(p.allergens.length > 0 || p.ingredients) && (
          <details className="mt-3 rounded-xl border p-3 text-sm">
            <summary className="cursor-pointer font-semibold">Ingredients and allergens</summary>
            {p.allergens.length > 0 && <p className="mt-2"><strong>Contains:</strong> {p.allergens.join(", ")}</p>}
            {p.traces.length > 0 && <p className="mt-1 text-muted-foreground">May contain: {p.traces.join(", ")}</p>}
            {p.ingredients && <p className="mt-2 text-muted-foreground" style={{ whiteSpace: "normal" }}>{p.ingredients}</p>}
          </details>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {MEALS.map((x) => (
            <button key={x} type="button" data-variant="ghost" onClick={() => setM(x)} className={cn("rounded-full border px-3 py-1.5 text-sm", m === x ? "border-[#12b76a] bg-[#12b76a] font-semibold text-white" : "")}>{MEAL_LABEL[x]}</button>
          ))}
        </div>
        <label className="mt-3 flex items-center justify-between gap-3 rounded-xl border p-3 text-sm">
          <span>Save to My foods for one-tap next time</span>
          <Switch checked={save} onCheckedChange={setSave} />
        </label>

        <motion.button
          type="button"
          data-variant="hero"
          onClick={add}
          disabled={pending || done || p.per100.kcal == null}
          whileTap={{ scale: 0.97 }}
          className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-lg font-semibold text-white shadow-lg"
          style={{ background: done ? "#12b76a" : "linear-gradient(135deg,#12b76a,#465fff)" }}
        >
          {done ? <><Check className="size-5" /> Added</> : pending ? <Loader2 className="size-5 animate-spin" /> : <>Add {v.kcal} kcal · {v.protein_g}g protein</>}
        </motion.button>
        <p className="mt-2 text-center text-xs text-muted-foreground" style={{ whiteSpace: "normal" }}>From Open Food Facts, a free shared database. Check the pack when it matters.</p>
      </DrawerContent>
    </Drawer>
  );
}
