"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Trophy } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { removeScore } from "@/app/workouts/actions";
import { MUSCLE, type Exercise } from "@/lib/gym";
import { fmtMetric, fmtScore, keysOf, METRIC_CHIPS, metricsOf, rankMetric, SCORE_KIND, type MetricKey, type Score } from "@/lib/gym-scores";
import { cn } from "@/lib/utils";
import { TrendChart } from "./trend";

const fmtDate = (d: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

/** One movement: its trend for each score type, best, last and every score. */
export function MovementSheet({ ex, scores, onClose, onLog, onRemoved }: {
  ex: Exercise | null; scores: Score[]; onClose: () => void; onLog: (id: string) => void; onRemoved: (id: string) => void;
}) {
  return (
    <Drawer open={!!ex} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DrawerContent className="h-[90dvh]">
        {ex && <Body key={ex.id} ex={ex} scores={scores.filter((s) => s.exercise_id === ex.id)} onLog={onLog} onRemoved={onRemoved} />}
      </DrawerContent>
    </Drawer>
  );
}

function Body({ ex, scores, onLog, onRemoved }: { ex: Exercise; scores: Score[]; onLog: (id: string) => void; onRemoved: (id: string) => void }) {
  // Every number this movement has been logged with (weight, reps, time …), each with its own trend
  const kinds = METRIC_CHIPS.filter((k) => scores.some((s) => metricsOf(s)[k] != null));
  const lastAll = scores[scores.length - 1];
  const [kind, setKind] = useState<MetricKey | null>(lastAll ? keysOf(metricsOf(lastAll))[0] ?? null : null);
  const k = kind && kinds.includes(kind) ? kind : kinds[0];
  const list = k ? scores.filter((s) => metricsOf(s)[k] != null) : [];
  const val = (s: Score | undefined) => (s && k ? metricsOf(s)[k] : undefined);
  const last = list[list.length - 1];
  const best = k ? list.reduce<Score | null>((b, s) => (!b || rankMetric(metricsOf(s), k, ex.name) > rankMetric(metricsOf(b), k, ex.name) ? s : b), null) : null;
  const first = list[0];
  const [confirm, setConfirm] = useState<string | null>(null);
  const [, start] = useTransition();

  function remove(id: string) {
    if (confirm !== id) return setConfirm(id);
    setConfirm(null);
    onRemoved(id);
    start(async () => {
      await removeScore(id);
      toast("Score deleted");
    });
  }

  const change = first && last && first.id !== last.id ? Number(val(last)) - Number(val(first)) : null;
  const fmtChange = (c: number) => {
    if (!k) return "–";
    const sign = c > 0 ? "+" : c < 0 ? "−" : "";
    return sign + fmtMetric(k, Math.abs(Math.round(c * 10) / 10));
  };

  return (
    <div>
      <div className="flex items-center gap-3">
        <span className="flex size-11 flex-none items-center justify-center rounded-xl text-sm font-bold text-white" style={{ background: MUSCLE[ex.muscle]?.color }}>{ex.name.slice(0, 2).toUpperCase()}</span>
        <div className="min-w-0">
          <DrawerTitle className="m-0 truncate text-xl font-bold !text-foreground">{ex.name}</DrawerTitle>
          <DrawerDescription className="text-sm text-muted-foreground">{scores.length ? `${scores.length} score${scores.length === 1 ? "" : "s"} logged` : "No scores yet"}</DrawerDescription>
        </div>
      </div>

      {kinds.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {kinds.map((x) => (
            <button key={x} type="button" data-variant="ghost" onClick={() => setKind(x)} className={cn("rounded-full border px-3 py-1.5 text-sm", k === x && "border-[#12b76a] bg-[#12b76a] text-white")}>{SCORE_KIND[x].emoji} {SCORE_KIND[x].label}</button>
          ))}
        </div>
      )}

      {k && (
        <>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Stat label={`Last ${SCORE_KIND[k].label.toLowerCase()}`} value={last ? fmtMetric(k, Number(val(last))) : "–"} />
            <Stat label="Best" value={best ? fmtMetric(k, Number(val(best))) : "–"} icon />
            <Stat label="Change" value={change == null ? "–" : fmtChange(change)} />
          </div>
          <div className="mt-4"><TrendChart scores={list} kind={k} name={ex.name} /></div>

          <p className="mb-1 mt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">History</p>
          <ul className="divide-y rounded-2xl border">
            {[...scores].reverse().map((s) => (
              <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 font-semibold leading-snug">{fmtScore(s)}{best?.id === s.id && <Trophy className="size-3.5 text-amber-500" />}</p>
                  <p className="truncate text-xs text-muted-foreground">{fmtDate(s.day)}{s.note ? ` · ${s.note}` : ""}</p>
                </div>
                <button type="button" data-variant="ghost" onClick={() => remove(s.id)} aria-label="Delete score" className={cn("flex h-8 flex-none items-center gap-1 rounded-full px-2.5 text-xs font-medium", confirm === s.id ? "bg-red-500 text-white" : "text-muted-foreground hover:bg-muted")}>
                  <Trash2 className="size-3.5" />{confirm === s.id && "Delete?"}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="sheet-footer -mx-5 mt-4 bg-card px-5 pt-2">
        <button type="button" data-variant="hero" onClick={() => onLog(ex.id)} className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#12b76a] text-lg font-semibold text-white shadow-lg">
          <Plus className="size-5" /> Log a new score
        </button>
      </div>
    </div>
  );
}

function Stat({ label, value, icon }: { label: string; value: string; icon?: boolean }) {
  return (
    <div className="min-w-0 rounded-2xl bg-muted/50 p-2.5">
      <p className="flex items-center gap-1 text-xs text-muted-foreground">{icon && <Trophy className="size-3 text-amber-500" />}{label}</p>
      <p className="truncate text-sm font-bold">{value}</p>
    </div>
  );
}
