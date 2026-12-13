import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatShortDate, gbp } from "@/lib/dates";
import { firstLoggedDay, loadInsights, PRESETS, resolveRange, type Summary } from "@/lib/stats";
import { TrendChart } from "@/components/trend-chart";
import { Nav } from "../nav";

export const dynamic = "force-dynamic";

const litres = (ml: number) => `${Number((ml / 1000).toFixed(2))} L`;
const kcal = (v: number) => `${Math.round(v).toLocaleString("en-GB")} kcal`;
const whole = (v: number) => Math.round(v).toLocaleString("en-GB");
const money0 = (v: number) => gbp(v).replace(/\.00$/, "");

/** Change against the previous period of the same length. better = which direction is good. */
function Delta({ now, before, better, fmt }: { now: number; before: number; better: "up" | "down" | "none"; fmt?: (v: number) => string }) {
  if (!before && !now) return <span>No data before either</span>;
  if (!before) return <span>New this period</span>;
  const diff = now - before;
  if (Math.abs(diff) < 1e-9) return <span>Same as before</span>;
  const pct = Math.round((diff / before) * 100);
  const up = diff > 0;
  const good = better === "none" ? null : (better === "up") === up;
  return (
    <span>
      <b className={good == null ? "" : good ? "up" : "down"}>{up ? "▲" : "▼"} {Math.abs(pct)}%</b> vs before{fmt ? ` (${fmt(before)})` : ""}
    </span>
  );
}

function Stat({ k, v, d }: { k: string; v: React.ReactNode; d?: React.ReactNode }) {
  return (
    <div className="stat">
      <div className="k">{k}</div>
      <div className="v">{v}</div>
      {d && <div className="d">{d}</div>}
    </div>
  );
}

export default async function InsightsPage({ searchParams }: { searchParams: Promise<{ range?: string; from?: string; to?: string }> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  const first = sp.range === "all" ? await firstLoggedDay(supabase) : null;
  const r = resolveRange(sp, first);
  const ins = await loadInsights(supabase, r);
  const c: Summary = ins.cur;
  const p: Summary = ins.prev;
  const perWeek = (v: number) => (r.days >= 7 ? (v / r.days) * 7 : v);
  const unitWord = ins.bucketUnit === "day" ? "day" : ins.bucketUnit === "week" ? "week" : "month";
  const g = ins.gymVsRest;

  return (
    <>
      <Nav current="insights" />
      <h1>Insights</h1>

      <section className="card">
        <div className="filters" style={{ marginBottom: 10 }}>
          {PRESETS.map((x) => (
            <Link key={x.key} href={`/insights?range=${x.key}`} className={`chip${r.key === x.key ? " on" : ""}`}>{x.label}</Link>
          ))}
        </div>
        <form className="row" action="/insights" style={{ gap: 8, flexWrap: "wrap", alignItems: "center", margin: 0 }}>
          <input type="hidden" name="range" value="custom" />
          <input type="date" name="from" defaultValue={r.from} aria-label="From" />
          <span className="meta">to</span>
          <input type="date" name="to" defaultValue={r.to} aria-label="To" />
          <button className="chip">Show these dates</button>
        </form>
        <p className="meta" style={{ marginTop: 8, whiteSpace: "normal" }}>
          {formatShortDate(r.from)} to {formatShortDate(r.to)} ({r.days} day{r.days === 1 ? "" : "s"}). Compared with the {r.days} days before: {formatShortDate(r.prevFrom)} to {formatShortDate(r.prevTo)}.
        </p>
      </section>

      <section className="card">
        <h2>Gym and training</h2>
        <div className="stat-grid">
          <Stat k="Sessions done" v={whole(c.gym)} d={<Delta now={c.gym} before={p.gym} better="up" fmt={whole} />} />
          <Stat k="Per week" v={perWeek(c.gym).toFixed(1)} d={c.gymPlanned ? `${c.gym} of ${c.gymPlanned} planned done` : "None planned"} />
          <Stat k="Time trained" v={c.gymMin ? `${Math.floor(c.gymMin / 60)} h ${c.gymMin % 60} min` : "–"} d={<Delta now={c.gymMin} before={p.gymMin} better="up" />} />
          <Stat k="Longest run" v={`${c.bestGymStreakWeeks} week${c.bestGymStreakWeeks === 1 ? "" : "s"}`} d="in a row with at least 1 session" />
        </div>
        <h3 className="meta" style={{ margin: "14px 0 4px" }}>Sessions per {unitWord}</h3>
        <TrendChart points={ins.buckets.map((b) => ({ label: b.label, title: b.title, value: b.gym }))} color="var(--c-health)" format={(v) => `${whole(v)} session${Math.round(v) === 1 ? "" : "s"}`} />
      </section>

      <section className="card">
        <h2>Water and drinks</h2>
        <div className="stat-grid">
          <Stat k="Water a day" v={litres(c.waterAvg)} d={<Delta now={c.waterAvg} before={p.waterAvg} better="up" fmt={litres} />} />
          <Stat k="Days at goal" v={`${c.waterGoalDays} of ${c.days}`} d={`Goal ${litres(ins.goals.water)}`} />
          <Stat k="Caffeine a day" v={`${whole(c.caffeineAvg)} mg`} d={<Delta now={c.caffeineAvg} before={p.caffeineAvg} better="down" />} />
          <Stat k="Days logged" v={`${c.drinkDays} of ${c.days}`} />
        </div>
        <h3 className="meta" style={{ margin: "14px 0 4px" }}>Water a day{ins.bucketUnit === "day" ? "" : `, average per ${unitWord}`}</h3>
        <TrendChart points={ins.buckets.map((b) => ({ label: b.label, title: b.title, value: b.water || null }))} color="#0ba5ec" format={litres} goal={ins.goals.water} goalLabel={`Goal ${litres(ins.goals.water)}`} />
      </section>

      <section className="card">
        <h2>Calories</h2>
        <div className="stat-grid">
          <Stat k="Calories a day" v={c.foodDays ? kcal(c.kcalAvg) : "–"} d={<Delta now={c.kcalAvg} before={p.kcalAvg} better="none" fmt={kcal} />} />
          <Stat k="Days within goal" v={`${c.kcalInGoalDays} of ${c.foodDays}`} d={`Goal ${kcal(ins.goals.kcal)}, days you logged`} />
          <Stat k="Days logged" v={`${c.foodDays} of ${c.days}`} />
        </div>
        <h3 className="meta" style={{ margin: "14px 0 4px" }}>Calories a day (food and drinks){ins.bucketUnit === "day" ? "" : `, average per ${unitWord}`}</h3>
        <TrendChart points={ins.buckets.map((b) => ({ label: b.label, title: b.title, value: b.kcal }))} color="#f79009" format={kcal} goal={ins.goals.kcal} goalLabel={`Goal ${kcal(ins.goals.kcal)}`} />
      </section>

      <section className="card">
        <h2>Protein and nutrients</h2>
        <div className="stat-grid">
          <Stat k="Protein a day" v={c.foodDays ? `${whole(c.proteinAvg)} g` : "–"} d={<Delta now={c.proteinAvg} before={p.proteinAvg} better="up" fmt={(v) => `${whole(v)} g`} />} />
          <Stat k="Protein goal hit" v={ins.goals.protein ? `${c.proteinGoalDays} of ${c.foodDays} days` : "–"} d={ins.goals.protein ? `Goal ${ins.goals.protein} g` : "Set a goal on Calories"} />
          <Stat k="Carbs a day" v={c.foodDays ? `${whole(c.carbsAvg)} g` : "–"} d={<Delta now={c.carbsAvg} before={p.carbsAvg} better="none" fmt={(v) => `${whole(v)} g`} />} />
          <Stat k="Fat a day" v={c.foodDays ? `${whole(c.fatAvg)} g` : "–"} d={<Delta now={c.fatAvg} before={p.fatAvg} better="none" fmt={(v) => `${whole(v)} g`} />} />
          <Stat k="Fibre a day" v={c.foodDays ? `${whole(c.fibreAvg)} g` : "–"} d={`Aim ${ins.goals.fibre} g`} />
          <Stat k="Sugar a day" v={c.foodDays ? `${whole(c.sugarAvg)} g` : "–"} d={<Delta now={c.sugarAvg} before={p.sugarAvg} better="down" fmt={(v) => `${whole(v)} g`} />} />
          <Stat k="Salt a day" v={c.foodDays ? `${(Math.round(c.saltAvg * 10) / 10).toLocaleString("en-GB")} g` : "–"} d={`Limit ${ins.goals.salt} g`} />
        </div>
        <h3 className="meta" style={{ margin: "14px 0 4px" }}>Protein a day{ins.bucketUnit === "day" ? "" : `, average per ${unitWord}`}</h3>
        <TrendChart points={ins.buckets.map((b) => ({ label: b.label, title: b.title, value: b.protein }))} color="#7a5af8" format={(v) => `${whole(v)} g`} {...(ins.goals.protein ? { goal: ins.goals.protein, goalLabel: `Goal ${ins.goals.protein} g` } : {})} />
        <p className="meta" style={{ marginTop: 6, whiteSpace: "normal" }}>Averages count only days you logged food. Older entries from before scanning only had calories and protein.</p>
      </section>

      <section className="card">
        <h2>Gym days against other days</h2>
        {g.gymDays === 0 ? (
          <p className="empty">No gym sessions ticked as done in this period yet.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="ins-table">
              <thead>
                <tr><th></th><th>Gym days ({g.gymDays})</th><th>Other days ({g.restDays})</th></tr>
              </thead>
              <tbody>
                <tr><td>Calories</td><td>{g.kcalGym == null ? "–" : kcal(g.kcalGym)}</td><td>{g.kcalRest == null ? "–" : kcal(g.kcalRest)}</td></tr>
                <tr><td>Protein</td><td>{g.proteinGym == null ? "–" : `${whole(g.proteinGym)} g`}</td><td>{g.proteinRest == null ? "–" : `${whole(g.proteinRest)} g`}</td></tr>
                <tr><td>Water</td><td>{g.waterGym == null ? "–" : litres(g.waterGym)}</td><td>{g.waterRest == null ? "–" : litres(g.waterRest)}</td></tr>
                <tr><td>Habits done</td><td>{g.habitGym == null ? "–" : `${g.habitGym}%`}</td><td>{g.habitRest == null ? "–" : `${g.habitRest}%`}</td></tr>
              </tbody>
            </table>
          </div>
        )}
        <p className="meta" style={{ marginTop: 8, whiteSpace: "normal" }}>Averages on days you logged. A pattern, not proof of cause.</p>
      </section>

      <section className="card">
        <h2>Habits</h2>
        <div className="stat-grid">
          <Stat k="Done when due" v={c.habitPct == null ? "–" : `${c.habitPct}%`} d={c.habitPct != null && p.habitPct != null ? <Delta now={c.habitPct} before={p.habitPct} better="up" /> : undefined} />
          <Stat k="Ticks" v={whole(c.habitDone)} d={<Delta now={c.habitDone} before={p.habitDone} better="up" fmt={whole} />} />
        </div>
        {ins.habits.length > 0 && (
          <ul className="items" style={{ marginTop: 10 }}>
            {ins.habits.map((h) => {
              const pct = h.due ? Math.round((h.done / h.due) * 100) : 0;
              return (
                <li key={h.id} style={{ display: "block" }}>
                  <div className="row-between"><span>{h.title}</span><strong>{h.done} of {h.due} · {pct}%</strong></div>
                  <div style={{ height: 8, borderRadius: 99, background: "var(--muted)", overflow: "hidden", marginTop: 4 }}>
                    <div style={{ width: `${Math.min(100, pct)}%`, height: "100%", background: "var(--c-habits)", borderRadius: 99, transformOrigin: "left", animation: "grow-x .8s cubic-bezier(.2,.8,.2,1) both" }} />
                  </div>
                  <span className="meta">Best run in this period: {h.best} in a row</span>
                </li>
              );
            })}
          </ul>
        )}
        <h3 className="meta" style={{ margin: "14px 0 4px" }}>Done when due, per {unitWord}</h3>
        <TrendChart points={ins.buckets.map((b) => ({ label: b.label, title: b.title, value: b.habitPct }))} color="var(--c-habits)" format={(v) => `${Math.round(v)}%`} />
      </section>

      <section className="card">
        <h2>Tasks and job search</h2>
        <div className="stat-grid">
          <Stat k="Tasks done" v={whole(c.tasksDone)} d={<Delta now={c.tasksDone} before={p.tasksDone} better="up" fmt={whole} />} />
          <Stat k="Tasks per week" v={perWeek(c.tasksDone).toFixed(1)} />
          <Stat k="Job applications" v={whole(c.applications)} d={<Delta now={c.applications} before={p.applications} better="up" fmt={whole} />} />
          <Stat k="Reached interview" v={whole(c.interviews)} d="of those applications" />
        </div>
        <h3 className="meta" style={{ margin: "14px 0 4px" }}>Tasks done per {unitWord}</h3>
        <TrendChart points={ins.buckets.map((b) => ({ label: b.label, title: b.title, value: b.tasks }))} color="var(--c-work)" format={(v) => `${whole(v)} task${Math.round(v) === 1 ? "" : "s"}`} />
      </section>

      <section className="card">
        <h2>Money</h2>
        <div className="stat-grid">
          <Stat k="Income (Money page)" v={money0(c.income)} d={<Delta now={c.income} before={p.income} better="up" fmt={money0} />} />
          <Stat k="Bills and spending" v={money0(c.bills)} d={<Delta now={c.bills} before={p.bills} better="down" fmt={money0} />} />
          <Stat k="Bank: out" v={c.bankOut ? money0(c.bankOut) : "–"} d={c.bankOut || p.bankOut ? <Delta now={c.bankOut} before={p.bankOut} better="down" fmt={money0} /> : "Upload a statement on Bank"} />
          <Stat k="Shopping" v={money0(c.shopping)} d={<Delta now={c.shopping} before={p.shopping} better="down" fmt={money0} />} />
        </div>
        <h3 className="meta" style={{ margin: "14px 0 4px" }}>Spending per {unitWord} ({c.bankOut ? "from your bank" : "from Shopping"})</h3>
        <TrendChart points={ins.buckets.map((b) => ({ label: b.label, title: b.title, value: b.spend }))} color="var(--c-money)" format={money0} />
      </section>

      {r.days >= 14 && (
        <section className="card">
          <h2>By day of the week</h2>
          <div style={{ overflowX: "auto" }}>
            <table className="ins-table">
              <thead>
                <tr><th></th>{ins.weekdays.map((w) => <th key={w.name}>{w.name}</th>)}</tr>
              </thead>
              <tbody>
                <tr><td>Gym sessions</td>{ins.weekdays.map((w) => <td key={w.name}>{w.gym || "–"}</td>)}</tr>
                <tr><td>Water</td>{ins.weekdays.map((w) => <td key={w.name}>{w.water == null ? "–" : litres(w.water)}</td>)}</tr>
                <tr><td>Calories</td>{ins.weekdays.map((w) => <td key={w.name}>{w.kcal == null ? "–" : whole(w.kcal)}</td>)}</tr>
                <tr><td>Tasks done</td>{ins.weekdays.map((w) => <td key={w.name}>{w.tasks || "–"}</td>)}</tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      <p className="meta" style={{ whiteSpace: "normal" }}>
        Everything you log is kept. Nothing is deleted unless you delete it yourself, so you can look back over any dates.
      </p>
    </>
  );
}
