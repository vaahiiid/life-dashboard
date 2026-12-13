import Link from "next/link";
import { ArrowLeft, X } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { addDays, formatTime, londonToday } from "@/lib/dates";
import { Vessel } from "@/components/drinks/vessels";
import { drinkColor, vesselKind } from "@/lib/drink-visuals";
import { deleteLog } from "../actions";
import { Nav } from "../../nav";

export const dynamic = "force-dynamic";

const RANGES = [
  { key: "7", label: "7 days" },
  { key: "30", label: "30 days" },
  { key: "90", label: "3 months" },
  { key: "365", label: "1 year" },
];

type Log = { id: string; name: string; emoji: string; ml: number; water_ml: number; caffeine_mg: number; kcal: number; day: string; at: string };

const litres = (ml: number) => (ml >= 1000 ? `${Number((ml / 1000).toFixed(2))} L` : `${ml} ml`);

export default async function DrinkHistory({ searchParams }: { searchParams: Promise<{ days?: string; from?: string; to?: string }> }) {
  const sp = await searchParams;
  const today = londonToday();
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const custom = sp.from && sp.to && iso.test(sp.from) && iso.test(sp.to);
  const n = RANGES.some((r) => r.key === sp.days) ? Number(sp.days) : 30;
  const to = custom ? (sp.to! > today ? today : sp.to!) : today;
  const from = custom ? (sp.from! <= to ? sp.from! : to) : addDays(today, -(n - 1));

  const supabase = await createClient();
  const logs: Log[] = [];
  for (let lo = 0; lo < 50_000; lo += 1000) {
    const { data } = await supabase.from("drink_logs").select("id,name,emoji,ml,water_ml,caffeine_mg,kcal,day,at").gte("day", from).lte("day", to).order("at", { ascending: false }).range(lo, lo + 999);
    logs.push(...((data ?? []) as Log[]));
    if (!data || data.length < 1000) break;
  }
  const { data: profile } = await supabase.from("profiles").select("water_goal_ml,caffeine_limit_mg").maybeSingle();
  const goal = profile?.water_goal_ml ?? 2000;
  const limit = profile?.caffeine_limit_mg ?? 400;

  const days = new Map<string, Log[]>();
  for (const l of logs) days.set(l.day, [...(days.get(l.day) ?? []), l]);
  const list = [...days.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  const totalWater = logs.reduce((s, l) => s + l.water_ml, 0);
  const daysCount = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  const hit = list.filter(([, ls]) => ls.reduce((s, l) => s + l.water_ml, 0) >= goal).length;
  const fmtDay = (d: string) =>
    d === today ? "Today" : d === addDays(today, -1) ? "Yesterday" : new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

  return (
    <>
      <Nav current="drinks" />
      <div className="row-between" style={{ alignItems: "baseline" }}>
        <h1>Drinks history</h1>
        <Link href="/drinks" className="inline-flex items-center gap-1 font-medium"><ArrowLeft className="size-4" /> Back to Drinks</Link>
      </div>

      <section className="card">
        <div className="filters" style={{ marginBottom: 10 }}>
          {RANGES.map((r) => (
            <Link key={r.key} href={`/drinks/history?days=${r.key}`} className={`chip${!custom && n === Number(r.key) ? " on" : ""}`}>{r.label}</Link>
          ))}
        </div>
        <form className="row" action="/drinks/history" style={{ gap: 8, flexWrap: "wrap", alignItems: "center", margin: 0 }}>
          <input type="date" name="from" defaultValue={from} aria-label="From" />
          <span className="meta">to</span>
          <input type="date" name="to" defaultValue={to} aria-label="To" />
          <button className="chip">Show</button>
        </form>
        <div className="stat-grid" style={{ marginTop: 12 }}>
          <div className="stat"><div className="k">Water a day</div><div className="v">{list.length ? litres(Math.round(totalWater / list.length)) : "–"}</div><div className="d">on days you logged</div></div>
          <div className="stat"><div className="k">Goal reached</div><div className="v">{hit} of {daysCount}</div><div className="d">days</div></div>
          <div className="stat"><div className="k">Drinks logged</div><div className="v">{logs.length}</div></div>
        </div>
        <p className="meta" style={{ marginTop: 8 }}>For charts and comparisons, see <Link href="/insights">Insights</Link>.</p>
      </section>

      {list.length === 0 ? (
        <section className="card"><p className="empty">No drinks logged in these dates.</p></section>
      ) : (
        list.map(([day, ls]) => {
          const water = ls.reduce((s, l) => s + l.water_ml, 0);
          const caffeine = ls.reduce((s, l) => s + l.caffeine_mg, 0);
          const pct = Math.min(100, Math.round((water / goal) * 100));
          return (
            <section key={day} className="card">
              <div className="row-between" style={{ alignItems: "baseline" }}>
                <h2 style={{ margin: 0 }}>{fmtDay(day)}</h2>
                <span className="meta">{litres(water)} water · {caffeine} mg caffeine{caffeine > limit ? " (over limit)" : ""}</span>
              </div>
              <div style={{ height: 8, borderRadius: 99, background: "var(--muted)", overflow: "hidden", margin: "8px 0 4px" }}>
                <div style={{ width: `${pct}%`, height: "100%", borderRadius: 99, background: water >= goal ? "#12b76a" : "linear-gradient(90deg,#38bdf8,#2563eb)" }} />
              </div>
              <ul className="items">
                {ls.map((l) => (
                  <li key={l.id}>
                    <span className="flex h-10 w-9 items-end justify-center" aria-hidden>
                      <Vessel kind={vesselKind("", l.ml)} color={drinkColor(l.name)} size={34} animate={false} />
                    </span>
                    <span className="title grow">
                      {l.emoji} {l.name} · {litres(l.ml)}
                      <br />
                      <span className="meta">{formatTime(l.at)}{l.caffeine_mg ? ` · ${l.caffeine_mg} mg caffeine` : ""}{l.kcal ? ` · ${l.kcal} kcal` : ""}</span>
                    </span>
                    <form action={deleteLog}>
                      <input type="hidden" name="id" value={l.id} />
                      <button data-variant="ghost" aria-label={`Remove ${l.name}`} className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:text-destructive"><X className="size-4" /></button>
                    </form>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </>
  );
}
