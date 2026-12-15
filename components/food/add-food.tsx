"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { History, Loader2, PenLine, Plus, ScanBarcode, Search, ShoppingBasket, Sprout } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { BarcodeScanner } from "@/components/food/scanner";
import { NutriScore, ProductSheet } from "@/components/food/product-sheet";
import { quickAdd } from "@/app/food/actions";
import { MEAL_LABEL, MEALS, NUTRIENTS, type RecentFood } from "@/lib/food";
import type { Product } from "@/lib/food-product";
import { cn } from "@/lib/utils";

/** A recent food as a Product, so it opens with the amount you had last time. */
function fromRecent(r: RecentFood): Product {
  const g = r.grams && r.grams > 0 ? r.grams : null;
  const f = g ? 100 / g : 1;
  const per = (x: number) => Math.round(x * f * 100) / 100;
  return {
    source: "log", ref: r.ref, code: r.barcode ?? "", name: r.name, brand: null, quantity: null, image: null, drink: false, emoji: r.emoji,
    per100: { kcal: Math.round(r.kcal * f), protein_g: per(r.protein_g), carbs_g: per(r.carbs_g), sugar_g: per(r.sugar_g), fat_g: per(r.fat_g), sat_fat_g: per(r.sat_fat_g), fibre_g: per(r.fibre_g), salt_g: per(r.salt_g) },
    portions: [{ label: r.portion ? `as last time (${r.portion})` : "as last time", g: g ?? 100 }],
    lastPortion: null, lastGrams: g,
    servingG: g, servingLabel: r.portion, nutriscore: null, nova: null, ingredients: null, allergens: [], traces: [],
  };
}

async function getJson(url: string) {
  const r = await fetch(url);
  return r.json();
}

/**
 * One place to add food (MyFitnessPal / MacroFactor style): a single search box that looks through
 * what you've eaten before, a built-in list of ~7,400 everyday foods, and shop products; plus barcode scan.
 */
export function AddFood({ open, onClose, meal, recents, startScan = false }: { open: boolean; onClose: () => void; meal: string; recents: RecentFood[]; startScan?: boolean }) {
  const [m, setM] = useState(meal);
  const [q, setQ] = useState("");
  const [foods, setFoods] = useState<Product[] | null>(null);
  const [packs, setPacks] = useState<Product[] | null>(null);
  const [busyFoods, setBusyFoods] = useState(false);
  const [busyPacks, setBusyPacks] = useState(false);
  const [pick, setPick] = useState<Product | null>(null);
  const [scanning, setScanning] = useState(false);
  const [manual, setManual] = useState<{ barcode: string } | null>(null);
  const [, start] = useTransition();
  const seq = useRef(0);

  useEffect(() => {
    if (!open) return;
    setM(meal);
    if (startScan) setScanning(true);
  }, [open, meal, startScan]);

  // Search as you type: built-in foods straight away, shop products a moment later.
  useEffect(() => {
    const v = q.trim();
    const id = ++seq.current;
    if (v.length < 2 || /^\d{8,14}$/.test(v)) { setFoods(null); setPacks(null); return; }
    setBusyFoods(true);
    const t1 = setTimeout(async () => {
      try { const j = await getJson(`/api/food-db?q=${encodeURIComponent(v)}`); if (id === seq.current) setFoods(j.results ?? []); } catch { if (id === seq.current) setFoods([]); }
      if (id === seq.current) setBusyFoods(false);
    }, 180);
    setBusyPacks(true);
    const t2 = setTimeout(async () => {
      try { const j = await getJson(`/api/food-search?q=${encodeURIComponent(v)}`); if (id === seq.current) setPacks(j.results ?? []); } catch { if (id === seq.current) setPacks([]); }
      if (id === seq.current) setBusyPacks(false);
    }, 650);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [q]);

  const lookupBarcode = useCallback(async (code: string) => {
    setScanning(false);
    setBusyPacks(true);
    try {
      const j = await getJson(`/api/food-search?barcode=${encodeURIComponent(code)}`);
      const p = (j.results ?? [])[0] as Product | undefined;
      if (p) setPick(p);
      else if (j.error) toast.error(j.error);
      else { toast("That barcode isn't in the database yet. Type the numbers from the pack."); setManual({ barcode: j.code ?? "" }); }
    } catch {
      toast.error("Couldn't look that barcode up. Check your signal and try again.");
    }
    setBusyPacks(false);
  }, []);

  async function openRecent(r: RecentFood) {
    const id = r.ref?.startsWith("usda:") ? r.ref.slice(5) : null;
    if (id) {
      try {
        const j = await getJson(`/api/food-db?id=${id}`);
        const p = (j.results ?? [])[0] as Product | undefined;
        if (p) return setPick({ ...p, lastPortion: r.portion, lastGrams: r.grams });
      } catch { /* fall back to what was logged */ }
    }
    setPick(fromRecent(r));
  }

  const s = q.trim().toLowerCase();
  const mine = useMemo(() => (s ? recents.filter((r) => r.name.toLowerCase().includes(s)).slice(0, 5) : recents.slice(0, 15)), [recents, s]);

  function again(r: RecentFood) {
    const fd = new FormData();
    fd.set("name", r.name); fd.set("emoji", r.emoji); fd.set("kcal", String(r.kcal)); fd.set("meal", m);
    for (const n of NUTRIENTS) fd.set(n.key, String(r[n.key]));
    if (r.grams) fd.set("grams", String(r.grams));
    if (r.ref) fd.set("ref", r.ref);
    if (r.portion) fd.set("portion", r.portion);
    if (r.barcode) fd.set("barcode", r.barcode);
    navigator.vibrate?.(20);
    start(async () => {
      await quickAdd(fd);
      toast.success(`${r.emoji} ${r.name} added to ${MEAL_LABEL[m]} · ${r.kcal} kcal`);
    });
  }

  const empty = s.length >= 2 && !busyFoods && !busyPacks && foods?.length === 0 && packs?.length === 0 && mine.length === 0;

  return (
    <>
      <Drawer open={open && !scanning && !pick && !manual} onOpenChange={(o) => { if (!o) { onClose(); setQ(""); } }}>
        <DrawerContent className="h-[92dvh]">
          <DrawerTitle className="m-0 text-xl font-bold !text-foreground">Add food</DrawerTitle>
          <DrawerDescription className="sr-only">Search everyday foods, shop products and your recent foods, or scan a barcode.</DrawerDescription>

          <div className="no-scrollbar -mx-5 mt-2 flex gap-1.5 overflow-x-auto px-5">
            {MEALS.map((x) => (
              <button key={x} type="button" data-variant="ghost" onClick={() => setM(x)} className={cn("flex-none rounded-full border px-3 py-1 text-sm", m === x && "border-[#12b76a] bg-[#12b76a] font-semibold text-white")}>{MEAL_LABEL[x]}</button>
            ))}
          </div>

          <form onSubmit={(e) => { e.preventDefault(); if (/^\d{8,14}$/.test(q.trim())) lookupBarcode(q.trim()); }} className="sticky top-0 z-10 -mx-5 mt-3 bg-card px-5 pb-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: egg, banana, Greek yoghurt…" className="!h-12 w-full !rounded-2xl !pl-11 !pr-14" enterKeyHint="search" />
              <button type="button" data-variant="ghost" onClick={() => setScanning(true)} aria-label="Scan a barcode" className="absolute right-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-xl bg-[#12b76a] text-white">
                <ScanBarcode className="size-5" />
              </button>
            </div>
          </form>

          {/* Recent / your foods */}
          {mine.length > 0 && (
            <Section icon={<History className="size-3.5" />} title={s ? "You've had" : "Recent"}>
              {mine.map((r) => (
                <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                  <button type="button" data-variant="ghost" onClick={() => openRecent(r)} className="flex min-w-0 items-center gap-3 rounded-xl px-1 py-2 text-left hover:bg-muted/60">
                    <span className="flex size-10 flex-none items-center justify-center rounded-xl bg-muted text-xl">{r.emoji}</span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{r.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{[r.portion, `${r.kcal} kcal`, r.protein_g ? `${Math.round(r.protein_g)}g protein` : null].filter(Boolean).join(" · ")}</span>
                    </span>
                  </button>
                  <motion.button type="button" data-variant="ghost" whileTap={{ scale: 0.85 }} onClick={() => again(r)} aria-label={`Add ${r.name} again`} className="flex size-10 items-center justify-center rounded-full bg-[#12b76a]/12 text-[#0e9f5d]">
                    <Plus className="size-5" />
                  </motion.button>
                </li>
              ))}
            </Section>
          )}
          {!s && recents.length === 0 && (
            <div className="mt-6 rounded-2xl border border-dashed p-5 text-center text-sm text-muted-foreground">
              Type any food, like <b>egg</b> or <b>banana</b>, or scan a pack. Foods you add show up here next time, ready for one tap.
            </div>
          )}

          {/* Everyday foods (built in) */}
          {s.length >= 2 && (
            <Section icon={<Sprout className="size-3.5" />} title="Everyday foods" busy={busyFoods && !foods}>
              {(foods ?? []).slice(0, 12).map((p) => (
                <li key={p.ref}>
                  <ResultRow onClick={() => setPick(p)} emoji={p.emoji ?? "🍽️"} title={p.name} sub={`${p.portions[0] ? `${p.portions[0].label} · ${Math.round(((p.per100.kcal ?? 0) * p.portions[0].g) / 100)} kcal` : `${p.per100.kcal ?? 0} kcal per 100g`}${p.per100.protein_g ? ` · ${Math.round(((p.per100.protein_g ?? 0) * (p.portions[0]?.g ?? 100)) / 100 * 10) / 10}g protein` : ""}`} />
                </li>
              ))}
              {foods && foods.length === 0 && <li className="px-1 py-2 text-sm text-muted-foreground">No everyday food matches. Try a simpler word.</li>}
            </Section>
          )}

          {/* Shop products (Open Food Facts) */}
          {s.length >= 2 && (
            <Section icon={<ShoppingBasket className="size-3.5" />} title="Shop products" busy={busyPacks && !packs}>
              {(packs ?? []).slice(0, 10).map((p, i) => (
                <li key={p.code + i}>
                  <ResultRow onClick={() => setPick(p)} image={p.image} emoji={p.drink ? "🥤" : "🛒"} title={p.name} sub={[p.brand, `${p.per100.kcal ?? 0} kcal per 100${p.drink ? "ml" : "g"}`].filter(Boolean).join(" · ")} right={p.nutriscore ? <span className="scale-75"><NutriScore grade={p.nutriscore} /></span> : null} />
                </li>
              ))}
              {packs && packs.length === 0 && <li className="px-1 py-2 text-sm text-muted-foreground">No shop products found.</li>}
            </Section>
          )}

          {empty && <p className="mt-4 text-center text-sm text-muted-foreground">Nothing found for &quot;{q.trim()}&quot;.</p>}

          <button type="button" data-variant="ghost" onClick={() => setManual({ barcode: "" })} className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed py-3 text-sm font-medium">
            <PenLine className="size-4" /> Can&apos;t find it? Type it in
          </button>
          <p className="mt-3 text-center text-[11px] text-muted-foreground">Everyday foods: USDA FoodData Central. Shop products: Open Food Facts.</p>
        </DrawerContent>
      </Drawer>

      <BarcodeScanner open={scanning} onClose={() => { setScanning(false); if (startScan && !pick) onClose(); }} onCode={lookupBarcode} />
      <ProductSheet product={pick} meal={m} onClose={() => { setPick(null); }} onAdded={(k, _p, name) => toast.success(`${name.split(",")[0]} added to ${MEAL_LABEL[m]} · ${k} kcal`)} />
      <ManualSheet open={!!manual} barcode={manual?.barcode ?? ""} meal={m} name={q} onClose={() => setManual(null)} />
    </>
  );
}

function Section({ icon, title, busy, children }: { icon: React.ReactNode; title: string; busy?: boolean; children: React.ReactNode }) {
  return (
    <div className="mt-3">
      <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{icon} {title} {busy && <Loader2 className="size-3.5 animate-spin" />}</p>
      <AnimatePresence initial={false}><ul className="grid gap-0.5">{children}</ul></AnimatePresence>
    </div>
  );
}

function ResultRow({ onClick, image, emoji, title, sub, right }: { onClick: () => void; image?: string | null; emoji: string; title: string; sub: string; right?: React.ReactNode }) {
  return (
    <motion.button type="button" data-variant="ghost" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} whileTap={{ scale: 0.98 }} onClick={onClick} className="flex w-full items-center gap-3 rounded-xl px-1 py-2 text-left hover:bg-muted/60">
      <span className="flex size-10 flex-none items-center justify-center overflow-hidden rounded-xl bg-muted text-xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {image ? <img src={image} alt="" className="size-full bg-white object-contain" loading="lazy" /> : emoji}
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 font-medium leading-snug">{title}</span>
        <span className="block truncate text-xs text-muted-foreground">{sub}</span>
      </span>
      {right}
    </motion.button>
  );
}

/** Type in a food yourself: only a name and calories are needed; the rest is folded away. */
function ManualSheet({ open, barcode, meal, name, onClose }: { open: boolean; barcode: string; meal: string; name: string; onClose: () => void }) {
  const [pending, start] = useTransition();
  const [m, setM] = useState(meal);
  useEffect(() => { if (open) setM(meal); }, [open, meal]);
  return (
    <Drawer open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DrawerContent>
        <DrawerTitle className="m-0 text-xl font-bold !text-foreground">Type it in</DrawerTitle>
        <DrawerDescription className="text-sm text-muted-foreground">{barcode ? `Barcode ${barcode}. Copy the numbers from the pack.` : "Use the numbers for the amount you ate."}</DrawerDescription>
        <form
          key={String(open) + barcode}
          action={(fd) => start(async () => { fd.set("meal", m); await quickAdd(fd); toast.success(`${fd.get("name")} added to ${MEAL_LABEL[m]}`); onClose(); })}
          className="mt-3 grid gap-3"
        >
          <input type="hidden" name="barcode" value={barcode} />
          {barcode && <input type="hidden" name="ref" value={`off:${barcode}`} />}
          <div className="grid grid-cols-[4rem_minmax(0,1fr)] gap-2">
            <label className="text-xs">Icon<input name="emoji" placeholder="🍽️" className="w-full text-center" /></label>
            <label className="text-xs">Name<input name="name" defaultValue={name.trim()} placeholder="e.g. Chicken wrap" required className="w-full" /></label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs">Calories (kcal)<input name="kcal" inputMode="numeric" placeholder="0" className="w-full" /></label>
            <label className="text-xs">Protein (g)<input name="protein_g" inputMode="decimal" className="w-full" /></label>
          </div>
          <details className="rounded-xl border p-3 text-sm">
            <summary className="cursor-pointer font-medium">More: carbs, fat, sugar, fibre, salt, weight</summary>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {NUTRIENTS.filter((n) => n.key !== "protein_g").map((n) => (
                <label key={n.key} className="text-xs">{n.short} g<input name={n.key} inputMode="decimal" className="w-full" /></label>
              ))}
              <label className="text-xs">Weight g<input name="grams" inputMode="decimal" className="w-full" /></label>
              <label className="col-span-2 text-xs">Portion<input name="portion" placeholder="1 wrap" className="w-full" /></label>
            </div>
          </details>
          <div className="flex flex-wrap gap-1.5">
            {MEALS.map((x) => (
              <button key={x} type="button" data-variant="ghost" onClick={() => setM(x)} className={cn("rounded-full border px-3 py-1 text-sm", m === x && "border-[#12b76a] bg-[#12b76a] font-semibold text-white")}>{MEAL_LABEL[x]}</button>
            ))}
          </div>
          <button data-variant="hero" disabled={pending} className="h-13 rounded-2xl bg-[#12b76a] py-3.5 text-lg font-semibold text-white disabled:opacity-50">{pending ? "Adding…" : "Add"}</button>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
