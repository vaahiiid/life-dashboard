/**
 * One series of bars with an optional goal line. Hover (or tap) a bar to see its exact value.
 * Kept to one axis and one colour on purpose: each measure gets its own small chart.
 */
export function TrendChart({
  points,
  color,
  format,
  goal,
  goalLabel,
  height = 140,
}: {
  points: { label: string; title: string; value: number | null }[];
  color: string;
  format: (v: number) => string;
  goal?: number;
  goalLabel?: string;
  height?: number;
}) {
  const values = points.map((p) => p.value ?? 0);
  const max = Math.max(1, goal ?? 0, ...values) * 1.08;
  const n = points.length || 1;
  const W = 600;
  const H = height;
  const top = 14;
  const bottom = 22;
  const plotH = H - top - bottom;
  const slot = W / n;
  const gap = Math.min(6, Math.max(2, slot * 0.25));
  const barW = Math.max(1.5, slot - gap);
  const y = (v: number) => top + plotH - (v / max) * plotH;
  const every = Math.ceil(n / 12); // at most about 12 labels under the bars
  const hasData = values.some((v) => v > 0);

  return (
    <div className="trend">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" role="img" aria-label="Chart">
        <line x1="0" x2={W} y1={top + plotH} y2={top + plotH} stroke="var(--line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        {goal ? (
          <line x1="0" x2={W} y1={y(goal)} y2={y(goal)} stroke="var(--muted-foreground)" strokeDasharray="4 4" strokeWidth="1" vectorEffect="non-scaling-stroke" opacity=".6" />
        ) : null}
        {points.map((p, i) => {
          const v = p.value ?? 0;
          const h = Math.max(v > 0 ? 2 : 0, (v / max) * plotH);
          const x = i * slot + gap / 2;
          return (
            <g key={i} className="trend-bar">
              {/* Wide invisible target so thin bars are easy to hover or tap. */}
              <rect x={i * slot} y={top} width={slot} height={plotH} fill="transparent" />
              <rect x={x} y={top + plotH - h} width={barW} height={h} rx={Math.min(4, barW / 2)} fill={color} style={{ animationDelay: `${Math.min(i, 30) * 12}ms` }} />
              <title>{`${p.title}: ${p.value == null ? "nothing logged" : format(v)}`}</title>
            </g>
          );
        })}
      </svg>
      <div className="trend-axis" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {points.map((p, i) => (
          <span key={i}>{i % every === 0 ? p.label : ""}</span>
        ))}
      </div>
      <div className="trend-scale">
        <span>{hasData ? `Top ${format(max / 1.08)}` : "Nothing logged in this period yet"}</span>
        {goal ? <span>– – {goalLabel ?? `Goal ${format(goal)}`}</span> : null}
      </div>
    </div>
  );
}
