"use client";

import { useRef, useState } from "react";
import { Camera, Loader2 } from "lucide-react";

/** Shrinks the photo on the phone first, so it uploads fast. The photo itself is not kept. */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((ok) => canvas.toBlob((b) => ok(b!), "image/jpeg", 0.85));
}

export function ReceiptUpload() {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const body = new FormData();
      body.append("photo", await shrink(file), "receipt.jpg");
      const res = await fetch("/api/receipt", { method: "POST", body });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.id) throw new Error(json.error ?? "Could not read that receipt. Try a clearer photo, or type it in.");
      window.location.assign(`/shopping/${json.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div>
      <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
      <button type="button" onClick={() => input.current?.click()} disabled={busy} className="inline-flex items-center gap-2">
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
        {busy ? "Reading your receipt…" : "Snap or upload a receipt"}
      </button>
      <p className="meta" style={{ marginTop: 6, whiteSpace: "normal" }}>The app reads the shop, date, items and prices. You can fix anything after. The photo is not saved.</p>
      {error && <p role="alert" className="mt-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
    </div>
  );
}
