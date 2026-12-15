"use client";

import { Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmtAxis, fmtScore, metricsOf, rankMetric, type MetricKey, type Score, type ScoreKind } from "@/lib/gym-scores";
import { cn } from "@/lib/utils";

const GREEN = "#12b76a";
const fmtDate = (d: string, long = false) =>
  new Intl.DateTimeFormat("en-GB", long ? { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" } : { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

/** Tiny trend line with no axes, for lists. */
export function Sparkline({ points, className }: { kind: ScoreKind; points: { day: string; value: number }[]; className?: string }) {
  if (points.length < 2) return null;
  return (
    <div className={cn("pointer-events-none", className)} aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
          <YAxis hide domain={["dataMin", "dataMax"]} />
          <Line type="monotone" dataKey="value" stroke={GREEN} strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Best log of each day for one number (weight, time …), oldest first. Logs without that number are skipped. */
export function dailyBest(scores: Score[], key: MetricKey, name: string) {
  const m = new Map<string, Score>();
  for (const s of scores) {
    const ms = metricsOf(s);
    if (ms[key] == null) continue;
    const cur = m.get(s.day);
    if (!cur || rankMetric(ms, key, name) > rankMetric(metricsOf(cur), key, name)) m.set(s.day, s);
  }
  return [...m.values()].sort((a, b) => a.day.localeCompare(b.day));
}

/** The movement's trend for one number: one line, hover/tap for the whole log. */
export function TrendChart({ scores, kind, name }: { scores: Score[]; kind: MetricKey; name: string }) {
  const data = dailyBest(scores, kind, name).map((s) => ({ day: s.day, value: Number(metricsOf(s)[kind]), label: fmtScore(s) }));
  if (data.length === 0) return null;
  if (data.length === 1) {
    return <p className="rounded-2xl border border-dashed p-4 text-center text-sm text-muted-foreground">One score so far ({data[0].label}). Your trend line starts with the next one.</p>;
  }
  return (
    <div className="h-56 w-full" role="img" aria-label={`${name} ${kind} trend: ${data.map((d) => `${fmtDate(d.day)} ${d.label}`).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 8, bottom: 0, left: -8 }}>
          <defs>
            <linearGradient id="gymTrend" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={GREEN} stopOpacity={0.25} />
              <stop offset="100%" stopColor={GREEN} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.08} />
          <XAxis dataKey="day" tickFormatter={(d) => fmtDate(d)} tick={{ fontSize: 11, fill: "var(--muted-foreground, #667085)" }} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis
            width={48}
            tick={{ fontSize: 11, fill: "var(--muted-foreground, #667085)" }}
            tickLine={false}
            axisLine={false}
            domain={["auto", "auto"]}
            allowDecimals={kind === "distance" || kind === "weight"}
            tickFormatter={(v) => fmtAxis(kind as ScoreKind, Number(v))}
          />
          <Tooltip
            cursor={{ stroke: GREEN, strokeOpacity: 0.4 }}
            content={({ active, payload }) => {
              const p = active && payload?.[0]?.payload;
              if (!p) return null;
              return (
                <div className="rounded-xl border bg-card px-3 py-2 text-sm shadow-lg">
                  <p className="text-xs text-muted-foreground">{fmtDate(p.day, true)}</p>
                  <p className="font-semibold">{p.label}</p>
                </div>
              );
            }}
          />
          <Area type="monotone" dataKey="value" stroke={GREEN} strokeWidth={2} fill="url(#gymTrend)" dot={{ r: 4, fill: GREEN, stroke: "var(--card, #fff)", strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
