"use client";

import { useEffect, useState, useTransition } from "react";
import { motion } from "motion/react";
import { Check, Loader2 } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Switch } from "@/components/ui/switch";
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
  // The amount is kept as text so the box can be emptied and retyped freely.
  const [amount, setAmount] = useState("100");
  const [m, setM] = useState(meal);
  const [save, setSave] = useState(true);
  const [pending, start] = useTransition();
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!product) return;
    setAmount(String(product.servingG ?? 100));
    setM(meal);
    setDone(false);
  }, [product, meal]);

  if (!product) return null;
  const p = product;
  const unit = p.drink ? "ml" : "g";
  const typed = Number(amount.replace(",", "."));
  const grams = Number.isFinite(typed) && typed > 0 ? Math.min(5000, Math.round(typed * 10) / 10) : 0;
  const v = forGrams(p, grams);
  const chips = p.servingG
    ? [{ g: p.servingG, label: "1 serving", sub: `${p.servingG}${unit}` }, { g: p.servingG * 2, label: "2 servings", sub: `${p.servingG * 2}${unit}` }, { g: 100, label: `100${unit}`, sub: "label amount" }]
    : [{ g: 50, label: `50${unit}`, sub: "small" }, { g: 100, label: `100${unit}`, sub: "label amount" }, { g: 200, label: `200${unit}`, sub: "large" }];
  const lights = (["fat_g", "sat_fat_g", "sugar_g", "salt_g"] as const).filter((k) => p.per100[k] != null);
  const missing = NUTRIENTS.filter((n) => p.per100[n.key] == null).map((n) => n.short.toLowerCase());
  const noData = p.per100.kcal == null;

  function add() {
    if (!grams || noData) return;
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

  const step = (n: number) => <span className="flex size-6 flex-none items-center justify-center rounded-full bg-[#12b76a] text-xs font-bold text-white">{n}</span>;

  return (
    <Drawer open onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>
        {/* What it is */}
        <div className="flex items-center gap-3">
          <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex size-16 flex-none items-center justify-center overflow-hidden rounded-2xl border bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {p.image ? <img src={p.image} alt="" className="size-full object-contain" /> : <span className="text-3xl">{p.drink ? "🥤" : "🛒"}</span>}
          </motion.div>
          <div className="min-w-0 flex-1">
            <DrawerTitle className="m-0 text-lg font-bold leading-tight !text-foreground">{p.name}</DrawerTitle>
            <DrawerDescription className="mt-0.5 truncate text-sm text-muted-foreground">{[p.brand, p.quantity].filter(Boolean).join(" · ") || "Found it"}</DrawerDescription>
          </div>
        </div>

        {noData && (
          <p className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" style={{ whiteSpace: "normal" }}>
            This product has no calories on file yet. Close this and use &quot;Type it in yourself&quot; with the numbers from the pack.
          </p>
        )}

        {/* Step 1: how much */}
        <p className="mt-5 flex items-center gap-2 font-semibold">{step(1)} How much did you have?</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {chips.map((c) => {
            const on = grams === c.g;
            return (
              <button key={c.label} type="button" data-variant="ghost" onClick={() => setAmount(String(Math.round(c.g * 10) / 10))} className={cn("relative rounded-2xl border px-2 py-2.5 text-center", on && "border-transparent")}>
                {on && <motion.span layoutId="portion-on" className="absolute inset-0 rounded-2xl" style={{ background: "color-mix(in srgb, #12b76a 16%, transparent)", boxShadow: "inset 0 0 0 2px #12b76a" }} />}
                <span className="relative block text-sm font-semibold">{c.label}</span>
                <span className="relative block text-xs text-muted-foreground">{c.sub}</span>
              </button>
            );
          })}
        </div>
        <label className="mt-3 flex items-center gap-3 rounded-2xl border px-3 py-2">
          <span className="text-sm text-muted-foreground">Or type your own amount</span>
          <input
            type="text"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^0-9.,]/g, "").slice(0, 6))}
            onFocus={(e) => e.target.select()}
            placeholder="0"
            aria-label={`Amount in ${unit}`}
            className="ml-auto !h-11 !w-24 text-right text-lg font-semibold"
          />
          <span className="w-6 font-semibold">{unit}</span>
        </label>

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

        <label className="mt-4 flex items-center justify-between gap-3 text-sm">
          <span>Keep in My foods for one tap next time</span>
          <Switch checked={save} onCheckedChange={setSave} />
        </label>

        {/* Everything else, folded away */}
        <details className="mt-4 rounded-2xl border p-3 text-sm">
          <summary className="cursor-pointer font-semibold">Full nutrition label, Nutri-Score and allergens</summary>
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
          <p className="mt-2 text-xs text-muted-foreground">Data from Open Food Facts. Check the pack when it matters.</p>
        </details>

        {/* Always visible */}
        <div className="sticky bottom-0 -mx-5 mt-4 bg-card px-5 pb-1 pt-3">
          <motion.button
            type="button"
            data-variant="hero"
            onClick={add}
            disabled={pending || done || noData || !grams}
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
