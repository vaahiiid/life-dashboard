"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Flashlight, Keyboard, ScanLine, X } from "lucide-react";
import { Drawer as D } from "vaul";

type Detector = { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string; format: string }[]> };
const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "qr_code"];

/**
 * Use the phone's own barcode reader when it has one (Chrome on Android), and otherwise the
 * ZXing reader (WebAssembly, served from our own site), which works in Safari on iPhone too.
 */
async function makeDetector(): Promise<Detector> {
  const Native = (globalThis as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector;
  if (Native) {
    const ok = await Native.getSupportedFormats().catch(() => [] as string[]);
    if (ok.includes("ean_13")) return new Native({ formats: FORMATS.filter((f) => ok.includes(f)) });
  }
  const lib = await import("barcode-detector/ponyfill");
  lib.prepareZXingModule({
    overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? `/vendor/${path}` : prefix + path) },
  });
  return new lib.BarcodeDetector({ formats: FORMATS as never[] }) as unknown as Detector;
}

export function BarcodeScanner({ open, onClose, onCode }: { open: boolean; onClose: () => void; onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<"starting" | "scanning" | "found" | "error">("starting");
  const [error, setError] = useState("");
  const [torch, setTorch] = useState<null | boolean>(null); // null = phone has no torch control
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");
  const track = useRef<MediaStreamTrack | null>(null);

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setStatus("starting");
    setError("");
    setTyping(false);
    setTorch(null);

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("nocamera");
        const [s, detector] = await Promise.all([
          navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } }),
          makeDetector(),
        ]);
        stream = s;
        if (stopped) return s.getTracks().forEach((t) => t.stop());
        const t = s.getVideoTracks()[0];
        track.current = t;
        const caps = (t.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean; focusMode?: string[] };
        if (caps.torch) setTorch(false);
        if (caps.focusMode?.includes("continuous")) t.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] }).catch(() => {});
        const v = video.current!;
        v.srcObject = s;
        await v.play();
        setStatus("scanning");
        const seen = new Map<string, number>();
        const tick = async () => {
          if (stopped) return;
          if (v.readyState >= 2) {
            const found = await detector.detect(v).catch(() => []);
            const code = found[0]?.rawValue?.trim();
            // Ask for the same code twice in a row, so a half-read barcode never slips through.
            if (code) {
              const n = (seen.get(code) ?? 0) + 1;
              seen.set(code, n);
              if (n >= 2 || found[0].format === "qr_code") {
                stopped = true;
                setStatus("found");
                navigator.vibrate?.(60);
                setTimeout(() => onCode(code), 350);
                return;
              }
            }
          }
          timer = setTimeout(tick, 90);
        };
        tick();
      } catch (e) {
        const name = (e as Error)?.name;
        setStatus("error");
        setError(
          name === "NotAllowedError"
            ? "Camera is blocked for this site. On iPhone: Settings, then Safari (or Chrome), then Camera, then Allow. On Android: tap the lock next to the address, then Permissions, then Camera."
            : name === "NotFoundError" || (e as Error)?.message === "nocamera"
              ? "No camera found on this device. Type the numbers under the barcode instead."
              : "The camera couldn't start. Close other apps using it and try again, or type the numbers.",
        );
        setTyping(true);
      }
    })();

    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
      track.current = null;
    };
  }, [open, onCode]);

  function toggleTorch() {
    const t = track.current;
    if (!t || torch === null) return;
    t.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }).then(() => setTorch(!torch)).catch(() => setTorch(null));
  }

  return (
    <D.Root handleOnly open={open} onOpenChange={(o) => !o && onClose()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/70" />
        <D.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto flex h-[94dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-black text-white outline-none">
          <D.Title className="sr-only">Scan a barcode</D.Title>
          <D.Description className="sr-only">Point the camera at the barcode or QR code on the pack.</D.Description>
          <div className="relative flex-1 overflow-hidden">
            <video ref={video} playsInline muted autoPlay className="absolute inset-0 size-full object-cover" />
            {/* Dim everything except the scan window */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <motion.div
                className="relative h-44 w-[78%] max-w-sm rounded-3xl"
                style={{ boxShadow: "0 0 0 9999px rgba(0,0,0,.55)" }}
                animate={status === "found" ? { scale: 1.06 } : { scale: 1 }}
                transition={{ type: "spring", stiffness: 300, damping: 18 }}
              >
                {["left-0 top-0 border-l-4 border-t-4 rounded-tl-3xl", "right-0 top-0 border-r-4 border-t-4 rounded-tr-3xl", "left-0 bottom-0 border-l-4 border-b-4 rounded-bl-3xl", "right-0 bottom-0 border-r-4 border-b-4 rounded-br-3xl"].map((c) => (
                  <span key={c} className={`absolute size-10 ${c}`} style={{ borderColor: status === "found" ? "#12b76a" : "#fff", transition: "border-color .2s" }} />
                ))}
                {status === "scanning" && (
                  <motion.span
                    className="absolute inset-x-4 h-0.5 rounded-full"
                    style={{ background: "linear-gradient(90deg,transparent,#5cf2a6,transparent)", boxShadow: "0 0 12px 2px #12b76a" }}
                    initial={{ top: "12%" }}
                    animate={{ top: ["12%", "88%", "12%"] }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                  />
                )}
                <AnimatePresence>
                  {status === "found" && (
                    <motion.span initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="absolute inset-0 m-auto flex size-16 items-center justify-center rounded-full bg-[#12b76a] text-3xl">✓</motion.span>
                  )}
                </AnimatePresence>
              </motion.div>
            </div>

            <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4">
              <span className="mx-auto mt-0 h-1.5 w-12 rounded-full bg-white/40" />
            </div>
            <button type="button" data-variant="ghost" onClick={onClose} aria-label="Close scanner" className="absolute right-4 top-4 flex size-11 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur"><X className="size-5" /></button>
            {torch !== null && (
              <button type="button" data-variant="ghost" onClick={toggleTorch} aria-label="Torch" className="absolute left-4 top-4 flex size-11 items-center justify-center rounded-full backdrop-blur" style={{ background: torch ? "#fde047" : "rgba(0,0,0,.5)", color: torch ? "#000" : "#fff" }}><Flashlight className="size-5" /></button>
            )}
            <p className="absolute inset-x-0 bottom-6 px-6 text-center text-sm text-white/90">
              {status === "starting" && "Starting the camera…"}
              {status === "scanning" && "Point at the barcode or QR code on the pack"}
              {status === "found" && "Got it"}
            </p>
          </div>

          <div className="bg-neutral-950 px-5 pb-[max(18px,env(safe-area-inset-bottom))] pt-4">
            {error && <p className="mb-3 text-sm text-amber-300" style={{ whiteSpace: "normal" }}>{error}</p>}
            {typing ? (
              <form onSubmit={(e) => { e.preventDefault(); if (typed.replace(/\D/g, "").length >= 6) onCode(typed); }} className="flex gap-2">
                <input autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} inputMode="numeric" placeholder="Numbers under the barcode" className="flex-1 !border-white/20 !bg-white/10 !text-white" />
                <button data-variant="hero" className="rounded-xl bg-[#12b76a] px-4 font-semibold text-white">Find</button>
              </form>
            ) : (
              <button type="button" data-variant="ghost" onClick={() => setTyping(true)} className="mx-auto flex items-center gap-2 text-sm text-white/80"><Keyboard className="size-4" /> Type the numbers instead</button>
            )}
            <p className="mt-3 flex items-center justify-center gap-1 text-xs text-white/50"><ScanLine className="size-3.5" /> Works with supermarket barcodes and pack QR codes</p>
          </div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
