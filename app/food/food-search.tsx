"use client";

import { useCallback, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, Loader2, ScanBarcode, Search } from "lucide-react";
import { BarcodeScanner } from "@/components/food/scanner";
import { NutriScore, ProductSheet } from "@/components/food/product-sheet";
import { MEAL_LABEL, MEALS, NUTRIENTS } from "@/lib/food";
import type { Product } from "@/lib/food-product";
import { quickAdd } from "./actions";

export function FoodSearch({ meal }: { meal: string }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Product[] | null>(null);
  const [error, setError] = useState("");
  const [pick, setPick] = useState<Product | null>(null);
  const [scanning, setScanning] = useState(false);
  const [notFound, setNotFound] = useState("");
  const [manualOpen, setManualOpen] = useState(false);
  const manual = useRef<HTMLDetailsElement>(null);

  async function run(params: string, fromScan = false) {
    setBusy(true);
    setError("");
    setNotFound("");
    try {
      const r = await fetch(`/api/food-search?${params}`);
      const j = await r.json();
      const list = (j.results ?? []) as Product[];
      if (j.error) setError(j.error);
      if (params.startsWith("barcode")) {
        if (list.length) { setPick(list[0]); setResults(null); }
        else if (!j.error) { setNotFound(j.code ?? ""); setManualOpen(true); setResults(null); setTimeout(() => manual.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 100); }
      } else setResults(list);
    } catch {
      setError(fromScan ? "Couldn't look that barcode up. Check your signal and try again." : "Food search is busy. Try again, or add it yourself below.");
    }
    setBusy(false);
  }

  const onCode = useCallback((code: string) => {
    setScanning(false);
    run(`barcode=${encodeURIComponent(code)}`, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div>
      <motion.button
        type="button"
        data-variant="hero"
        onClick={() => setScanning(true)}
        whileTap={{ scale: 0.97 }}
        className="relative flex w-full items-center gap-4 overflow-hidden rounded-2xl p-4 text-left text-white shadow-lg"
        style={{ background: "linear-gradient(135deg,#12b76a 0%,#0ba5ec 55%,#465fff 100%)" }}
      >
        <motion.span className="absolute -right-6 -top-6 size-28 rounded-full bg-white/15" animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 3, repeat: Infinity }} />
        <span className="relative flex size-14 flex-none items-center justify-center rounded-2xl bg-white/20 backdrop-blur"><ScanBarcode className="size-8" /></span>
        <span className="relative">
          <span className="block text-lg font-bold">Scan a barcode</span>
          <span className="block text-sm text-white/85">Calories, protein, carbs, fat, sugar, fibre and salt in one go</span>
        </span>
        {busy && <Loader2 className="relative ml-auto size-6 animate-spin" />}
      </motion.button>

      <form
        onSubmit={(e) => { e.preventDefault(); const v = q.trim(); if (/^\d{8,14}$/.test(v)) run(`barcode=${v}`); else if (v.length > 1) run(`q=${encodeURIComponent(v)}`); }}
        className="mt-3 flex gap-2"
      >
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Or search: Greek yoghurt, Tesco wrap…" className="w-full !pl-9" />
        </div>
        <button className="inline-flex flex-none items-center gap-1">{busy ? <Loader2 className="size-4 animate-spin" /> : "Search"}</button>
      </form>
      {error && <p className="meta mt-2" style={{ whiteSpace: "normal" }}>{error}</p>}
      {notFound && (
        <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" style={{ whiteSpace: "normal" }}>
          Barcode {notFound} isn&apos;t in the food database yet. Copy the numbers from the pack label below and tick Save, so next time it&apos;s one tap.
        </p>
      )}

      <AnimatePresence>
        {results && (
          <motion.ul initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 grid gap-2">
            {results.length === 0 && <li className="meta">No match. Try other words, or add it yourself below.</li>}
            {results.map((r, i) => (
              <motion.li key={r.code + i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
                <button type="button" data-variant="ghost" onClick={() => setPick(r)} className="flex w-full items-center gap-3 rounded-xl border p-2 text-left transition hover:bg-muted/60">
                  <span className="flex size-12 flex-none items-center justify-center overflow-hidden rounded-lg border bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {r.image ? <img src={r.image} alt="" className="size-full object-contain" loading="lazy" /> : <span className="text-xl">🛒</span>}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{r.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {[r.brand, `${r.per100.kcal} kcal`, r.per100.protein_g != null ? `${r.per100.protein_g}g protein` : null].filter(Boolean).join(" · ")} per 100{r.drink ? "ml" : "g"}
                    </span>
                  </span>
                  {r.nutriscore && <span className="scale-75"><NutriScore grade={r.nutriscore} /></span>}
                </button>
              </motion.li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>

      <details ref={manual} open={manualOpen} onToggle={(e) => setManualOpen((e.target as HTMLDetailsElement).open)} className="mt-4 rounded-xl border p-3">
        <summary className="flex cursor-pointer list-none items-center justify-between font-semibold">Type it in yourself <ChevronDown className="size-4" /></summary>
        <form key={notFound} action={quickAdd} onSubmit={() => setTimeout(() => setNotFound(""), 50)} className="mt-3 grid gap-3">
          <input type="hidden" name="barcode" value={notFound} />
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs">Icon<input name="emoji" placeholder="🍽️" style={{ width: 52 }} /></label>
            <label className="text-xs" style={{ flex: "2 1 160px" }}>Name<input name="name" placeholder="e.g. Chicken wrap" required /></label>
            <label className="text-xs">Portion<input name="portion" placeholder="1 wrap" style={{ width: 90 }} /></label>
            <label className="text-xs">Weight g<input name="grams" inputMode="decimal" style={{ width: 76 }} /></label>
          </div>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            <label className="text-xs">kcal<input name="kcal" inputMode="numeric" required className="w-full" /></label>
            {NUTRIENTS.map((n) => (
              <label key={n.key} className="text-xs"><span><span style={{ color: n.color }}>●</span> {n.short} g</span><input name={n.key} inputMode="decimal" className="w-full" /></label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs">Meal
              <select name="meal" defaultValue={meal}>
                {MEALS.map((m) => <option key={m} value={m}>{MEAL_LABEL[m]}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="save" defaultChecked={!!notFound} /> Save to My foods</label>
            <button className="ml-auto">Add</button>
          </div>
          <p className="meta" style={{ whiteSpace: "normal" }}>Use the numbers for the amount you ate. Only kcal is needed; blanks count as 0.</p>
        </form>
      </details>

      <BarcodeScanner open={scanning} onClose={() => setScanning(false)} onCode={onCode} />
      <ProductSheet product={pick} meal={meal} onClose={() => setPick(null)} />
    </div>
  );
}
