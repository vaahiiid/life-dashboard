"use client";

import { useRef, useState } from "react";
import { Barcode, Loader2, Search } from "lucide-react";
import { quickAdd } from "./actions";

type R = { code: string; name: string; kcal100: number | null; protein100: number | null; servingG: number | null; servingLabel: string | null };

export function FoodSearch({ meal }: { meal: string }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<R[] | null>(null);
  const [error, setError] = useState("");
  const [pick, setPick] = useState<R | null>(null);
  const [grams, setGrams] = useState(100);
  const video = useRef<HTMLVideoElement>(null);
  const [scanning, setScanning] = useState(false);

  async function run(params: string) {
    setBusy(true);
    setError("");
    setPick(null);
    try {
      const r = await fetch(`/api/food-search?${params}`);
      const j = await r.json();
      setResults(j.results ?? []);
      if (j.error) setError(j.error);
      if ((j.results ?? []).length === 1 && params.startsWith("barcode")) choose(j.results[0]);
    } catch {
      setError("Food search is busy. Try again, or add it yourself below.");
    }
    setBusy(false);
  }

  function choose(r: R) {
    setPick(r);
    setGrams(r.servingG ?? 100);
  }

  async function scan() {
    // Barcode camera works in Chrome on Android; on iPhone type the numbers under the barcode instead.
    const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
    if (!BD) {
      setError("Your phone's browser can't scan barcodes here. Type the numbers under the barcode into the search box instead.");
      return;
    }
    setScanning(true);
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
    const v = video.current!;
    v.srcObject = stream;
    await v.play();
    const detector = new BD({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
    const stop = () => { stream.getTracks().forEach((t) => t.stop()); setScanning(false); };
    const t0 = Date.now();
    const tick = async () => {
      if (Date.now() - t0 > 20000) return stop();
      const found = await detector.detect(v).catch(() => []);
      if (found[0]?.rawValue) { stop(); setQ(found[0].rawValue); run(`barcode=${found[0].rawValue}`); return; }
      requestAnimationFrame(tick);
    };
    tick();
  }

  const kcal = pick?.kcal100 != null ? Math.round((pick.kcal100 * grams) / 100) : 0;
  const protein = pick?.protein100 != null ? Math.round((pick.protein100 * grams) / 10) / 10 : 0;

  return (
    <div>
      <form
        onSubmit={(e) => { e.preventDefault(); const v = q.trim(); if (/^\d{8,14}$/.test(v)) run(`barcode=${v}`); else run(`q=${encodeURIComponent(v)}`); }}
        className="flex flex-wrap gap-2"
      >
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a food or type a barcode" style={{ flex: "1 1 200px" }} />
        <button className="inline-flex items-center gap-1">{busy ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />} Search</button>
        <button type="button" data-variant="outline" onClick={scan} className="inline-flex h-10 items-center gap-1 rounded-md border px-3 text-sm"><Barcode className="size-4" /> Scan</button>
      </form>
      <video ref={video} playsInline muted className={scanning ? "mt-2 w-full max-w-sm rounded-lg" : "hidden"} />
      {error && <p className="meta mt-2" style={{ whiteSpace: "normal" }}>{error}</p>}

      {pick ? (
        <form action={quickAdd} onSubmit={() => setTimeout(() => { setPick(null); setResults(null); setQ(""); }, 50)} className="mt-3 grid gap-2 rounded-xl border p-3">
          <strong>{pick.name}</strong>
          <span className="meta">{pick.kcal100} kcal per 100 g{pick.servingLabel ? ` · serving ${pick.servingLabel}` : ""}</span>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs">Grams<input type="number" min={1} value={grams} onChange={(e) => setGrams(Math.max(1, Number(e.target.value) || 1))} style={{ width: 90 }} /></label>
            <label className="text-xs">Meal
              <select name="meal" defaultValue={meal}>
                <option value="breakfast">Breakfast</option><option value="lunch">Lunch</option><option value="dinner">Dinner</option><option value="snack">Snack</option>
              </select>
            </label>
            <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="save" /> Save to My foods</label>
          </div>
          <input type="hidden" name="name" value={pick.name.slice(0, 80)} />
          <input type="hidden" name="kcal" value={kcal} />
          <input type="hidden" name="protein_g" value={protein} />
          <input type="hidden" name="portion" value={`${grams} g`} />
          <div className="row-between"><span>{kcal} kcal · {protein} g protein</span><button>Add</button></div>
          <button type="button" data-variant="link" onClick={() => setPick(null)} className="justify-self-start text-sm underline">Back to results</button>
        </form>
      ) : (
        results && (
          <ul className="items mt-2">
            {results.length === 0 && <li className="meta">No match. Try other words, or add it yourself below.</li>}
            {results.map((r) => (
              <li key={r.code + r.name}>
                <button type="button" data-variant="ghost" onClick={() => choose(r)} className="title grow text-left">
                  {r.name}
                  <br />
                  <span className="meta">{r.kcal100} kcal / 100 g{r.servingG ? ` · serving ${r.servingG} g` : ""}</span>
                </button>
              </li>
            ))}
          </ul>
        )
      )}
      <p className="meta mt-2" style={{ whiteSpace: "normal" }}>From Open Food Facts, a free shared food database. Check the numbers against the pack when it matters.</p>
    </div>
  );
}
