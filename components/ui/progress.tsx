import { cn } from "@/lib/utils";

/** Tremor-style progress bar. */
export function Progress({ value, color = "var(--primary)", className }: { value: number; color?: string; className?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} className={cn("h-2 w-full overflow-hidden rounded-full", className)} style={{ background: `color-mix(in srgb, ${color} 15%, transparent)` }}>
      <div className="h-full rounded-full transition-all" style={{ width: `${v}%`, background: color }} />
    </div>
  );
}

/** Circular score, 0-100. */
export function ScoreRing({ value, size = 96, color = "var(--primary)", label }: { value: number; size?: number; color?: string; label?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const r = 15.5;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" role="img" aria-label={label ?? `${v} out of 100`}>
      <circle cx="18" cy="18" r={r} fill="none" stroke={`color-mix(in srgb, ${color} 15%, transparent)`} strokeWidth="3" />
      <circle cx="18" cy="18" r={r} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} transform="rotate(-90 18 18)" />
      <text x="18" y="20.5" textAnchor="middle" fontSize="9" fontWeight="700" fill="currentColor">{v}</text>
    </svg>
  );
}
