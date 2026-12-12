import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { addMonths, formatShortDate, gbp, londonToday } from "@/lib/dates";
import { BANK_CATEGORIES, CATEGORY_COLOURS, findSubscriptions } from "@/lib/bank";
import { deleteAllBank, deleteRule, setCategory } from "./actions";
import { StatementUpload } from "./upload";
import { Nav } from "../nav";

export const dynamic = "force-dynamic";

type Tx = { id: string; account: string; day: string; description: string; merchant: string; amount: number; category: string };

export default async function BankPage({ searchParams }: { searchParams: Promise<{ month?: string; cat?: string }> }) {
  const { month: m, cat } = await searchParams;
  const supabase = await createClient();
  const today = londonToday();

  const { data: latest } = await supabase.from("bank_transactions").select("day").order("day", { ascending: false }).limit(1);
  const lastDay = latest?.[0]?.day as string | undefined;
  // Open on the newest month that has bank lines, so a fresh upload is visible straight away.
  const month = m && /^\d{4}-\d{2}$/.test(m) ? m : (lastDay ?? today).slice(0, 7);
  const start = `${month}-01`;
  const end = addMonths(start, 1);
  const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${start}T12:00:00Z`));

  const [{ data: monthRows }, { data: recent }, { data: accountRows }, { data: rules }] = await Promise.all([
    supabase.from("bank_transactions").select("id,account,day,description,merchant,amount,category").gte("day", start).lt("day", end).order("day", { ascending: false }).order("created_at"),
    supabase.from("bank_transactions").select("merchant,amount,day,category").gte("day", addMonths(start, -3)).lt("day", end),
    supabase.from("bank_transactions").select("account").limit(1000),
    supabase.from("bank_rules").select("id,merchant,category").order("merchant"),
  ]);
  const txs = (monthRows ?? []) as Tx[];
  const accounts = [...new Set((accountRows ?? []).map((a) => a.account))];
  const real = txs.filter((t) => t.category !== "Transfers");
  const moneyIn = real.filter((t) => t.amount > 0).reduce((a, t) => a + Number(t.amount), 0);
  const moneyOut = real.filter((t) => t.amount < 0).reduce((a, t) => a - Number(t.amount), 0);
  const net = moneyIn - moneyOut;

  const byCat = new Map<string, number>();
  for (const t of real) if (t.amount < 0) byCat.set(t.category, (byCat.get(t.category) ?? 0) - Number(t.amount));
  const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
  const maxCat = Math.max(1, ...cats.map(([, v]) => v));
  const subs = findSubscriptions(((recent ?? []) as Tx[]).map((t) => ({ ...t, amount: Number(t.amount) })));
  const subsTotal = subs.reduce((a, s) => a + s.amount, 0);
  const shown = cat ? txs.filter((t) => t.category === cat) : txs;

  const prev = addMonths(start, -1).slice(0, 7);
  const next = addMonths(start, 1).slice(0, 7);

  return (
    <>
      <Nav current="bank" />
      <div className="row-between" style={{ alignItems: "baseline" }}>
        <h1>Bank · {monthName}</h1>
        <span className="meta">
          <Link href={`/bank?month=${prev}`}>← Prev</Link>
          {"  ·  "}
          <Link href={`/bank?month=${next}`}>Next →</Link>
        </span>
      </div>

      <section className="card">
        <h2>Add a statement</h2>
        <StatementUpload accounts={accounts} />
        <details style={{ marginTop: 10 }}>
          <summary className="meta" style={{ cursor: "pointer" }}>How do I get the CSV file from Lloyds?</summary>
          <ol className="meta" style={{ whiteSpace: "normal", paddingLeft: 18, marginTop: 6, lineHeight: 1.6 }}>
            <li>Sign in to Lloyds on a computer (the website, not the app).</li>
            <li>Open your current account.</li>
            <li>Click <strong>Download transactions</strong> (under the balance, or under &quot;Manage&quot;).</li>
            <li>Pick the dates (up to 1 year), choose <strong>Internet banking text/spreadsheet (.CSV)</strong>, and download.</li>
            <li>Come back here, choose that file and press Upload.</li>
          </ol>
          <p className="meta" style={{ whiteSpace: "normal" }}>
            Uploading the same dates twice is safe: lines already saved are skipped. Other UK banks&apos; CSV files work too.
            Sort code and account number are never saved.
          </p>
        </details>
      </section>

      {txs.length === 0 ? (
        <section className="card"><p className="empty">No bank lines for {monthName} yet. Upload a statement above.</p></section>
      ) : (
        <>
          <section className="card">
            <div className="row-between"><span>Money in</span><strong style={{ color: "#16a34a" }}>{gbp(moneyIn)}</strong></div>
            <div className="row-between"><span>Money out</span><strong>{gbp(moneyOut)}</strong></div>
            <div className="row-between" style={{ borderTop: "1px solid var(--line)", paddingTop: 6, marginTop: 6 }}>
              <span>Difference</span>
              <strong style={{ color: net < 0 ? "#dc2626" : "#16a34a" }}>{net < 0 ? "−" : "+"}{gbp(Math.abs(net))}</strong>
            </div>
            <p className="meta" style={{ marginTop: 6, whiteSpace: "normal" }}>Transfers between your own accounts are left out of these totals.</p>
          </section>

          <section className="card">
            <h2>Where it went</h2>
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }}>
              {cats.map(([name, v]) => (
                <li key={name}>
                  <Link href={cat === name ? `/bank?month=${month}` : `/bank?month=${month}&cat=${encodeURIComponent(name)}`} className="no-underline" style={{ color: "inherit" }}>
                    <div className="row-between" style={{ fontSize: ".9rem" }}>
                      <span style={{ fontWeight: cat === name ? 700 : 500 }}>{name}</span>
                      <strong>{gbp(v)}</strong>
                    </div>
                    <div style={{ height: 8, borderRadius: 99, background: "var(--muted)", overflow: "hidden" }}>
                      <div style={{ transformOrigin: "left", animation: "grow-x .8s cubic-bezier(.2,.8,.2,1) both", height: "100%", width: `${(v / maxCat) * 100}%`, background: CATEGORY_COLOURS[name] ?? "var(--primary)", borderRadius: 99 }} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="meta" style={{ marginTop: 8 }}>Tap a category to see only its lines.</p>
          </section>

          {subs.length > 0 && (
            <section className="card">
              <h2>Repeating payments found</h2>
              <p className="meta" style={{ whiteSpace: "normal", marginBottom: 6 }}>
                Paid about once a month: {gbp(subsTotal)} a month, about {gbp(subsTotal * 12)} a year. Check you still use each one.
              </p>
              <ul className="items">
                {subs.map((s) => (
                  <li key={s.merchant}>
                    <span className="title grow">
                      {s.merchant}
                      <br />
                      <span className="meta">{s.category} · last {formatShortDate(s.last)} · seen {s.count} times</span>
                    </span>
                    <strong>{gbp(s.amount)}</strong>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="card">
            <div className="row-between" style={{ alignItems: "baseline" }}>
              <h2>{cat ? `${cat} lines` : "All lines"} ({shown.length})</h2>
              {cat && <Link href={`/bank?month=${month}`} className="meta">Show all</Link>}
            </div>
            <ul className="items">
              {shown.map((t) => (
                <li key={t.id} style={{ flexWrap: "wrap" }}>
                  <span className="title grow" style={{ minWidth: 160 }}>
                    {t.merchant}
                    <br />
                    <span className="meta">{formatShortDate(t.day)}{accounts.length > 1 ? ` · ${t.account}` : ""} · {t.description}</span>
                  </span>
                  <form action={setCategory} className="row" style={{ gap: 6, margin: 0, alignItems: "center" }}>
                    <input type="hidden" name="id" value={t.id} />
                    <select name="category" defaultValue={t.category} style={{ maxWidth: 150 }}>
                      {BANK_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <label className="meta" style={{ flexDirection: "row", alignItems: "center", gap: 4, display: "flex" }} title="Use this category for every payment to this shop, now and in future uploads">
                      <input type="checkbox" name="remember" defaultChecked /> always
                    </label>
                    <button className="chip">Save</button>
                  </form>
                  <strong style={{ minWidth: 80, textAlign: "right", color: t.amount > 0 ? "#16a34a" : undefined }}>
                    {t.amount > 0 ? "+" : "−"}{gbp(Math.abs(t.amount))}
                  </strong>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {(rules ?? []).length > 0 && (
        <section className="card">
          <h2>Your category rules</h2>
          <ul className="items">
            {(rules ?? []).map((r) => (
              <li key={r.id}>
                <span className="title grow">{r.merchant} → {r.category}</span>
                <form action={deleteRule} style={{ margin: 0 }}>
                  <input type="hidden" name="id" value={r.id} />
                  <button className="chip">Remove</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <details>
          <summary className="meta" style={{ cursor: "pointer" }}>Delete all my bank data</summary>
          <form action={deleteAllBank} className="row" style={{ gap: 8, marginTop: 8, flexWrap: "wrap" }}>
            <input name="confirm" placeholder="Type DELETE" required pattern="DELETE" style={{ maxWidth: 160 }} />
            <button className="danger">Delete every bank line and rule</button>
          </form>
        </details>
      </section>
    </>
  );
}
