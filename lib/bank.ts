import { createHash } from "node:crypto";

/** Spending categories, in the order they are shown. */
export const BANK_CATEGORIES = [
  "Groceries",
  "Eating out",
  "Transport",
  "Bills",
  "Subscriptions",
  "Shopping",
  "Health and gym",
  "Cash",
  "Transfers",
  "Income",
  "Other",
] as const;

export const CATEGORY_COLOURS: Record<string, string> = {
  Groceries: "#f04438",
  "Eating out": "#f79009",
  Transport: "#0ba5ec",
  Bills: "#465fff",
  Subscriptions: "#7a5af8",
  Shopping: "#ee46bc",
  "Health and gym": "#12b76a",
  Cash: "#98a2b3",
  Transfers: "#667085",
  Income: "#16a34a",
  Other: "#475467",
};

export type ParsedTx = {
  day: string;
  description: string;
  merchant: string;
  amount: number;
  tx_type: string | null;
  balance: number | null;
};

/** Splits CSV text into rows. Handles quoted fields, commas and line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((f) => f.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== "")) rows.push(row);
  return rows;
}

function num(v: string | undefined): number | null {
  if (v == null) return null;
  const t = v.replace(/[£,\s]/g, "");
  if (!t) return null;
  // (12.50) or 12.50- style negatives
  const neg = /^\(.*\)$/.test(t) || /-$/.test(t);
  const n = Number(t.replace(/[()]/g, "").replace(/-$/, ""));
  if (!Number.isFinite(n)) return null;
  return neg ? -Math.abs(n) : n;
}

const MONTHS: Record<string, string> = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };

/** UK statements use day/month/year. Also accepts 2026-12-01 and 01 Dec 2026. */
function toIsoDate(v: string): string | null {
  const t = v.trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  m = t.match(/^(\d{1,2})[\s-]([A-Za-z]{3})[A-Za-z]*[\s-](\d{2,4})$/);
  if (m && MONTHS[m[2].toLowerCase()]) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${y}-${MONTHS[m[2].toLowerCase()]}-${m[1].padStart(2, "0")}`;
  }
  return null;
}

const TYPE_CODES = /^(DEB|DD|SO|FPO|FPI|BGC|CPT|TFR|BP|CHG|PAY|COR|DEP|CHQ|FEE|INT)$/i;

/** "TESCO STORES 3123 CD 1234 01DEC26" -> "Tesco Stores". Used to group the same shop. */
export function cleanMerchant(desc: string): string {
  let t = desc
    .replace(/\b(CD|CARD)\s*\d{3,}\b.*$/i, "") // card number and everything after
    .replace(/\b\d{2}[A-Z]{3}\d{2}\b/g, "") // 01DEC26
    .replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, "")
    .replace(/\b[A-Z]*\d{4,}[A-Z\d]*\b/gi, "") // long reference numbers
    .replace(/\b(GB|GBR|UK)\b\s*$/i, "")
    .replace(/[*#]/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  const words = t.split(" ").filter((w) => !TYPE_CODES.test(w));
  t = words.slice(0, 4).join(" ").trim() || desc.trim().slice(0, 30);
  return t
    .toLowerCase()
    .replace(/\b([a-z])/g, (c) => c.toUpperCase())
    .slice(0, 60);
}

const KEYWORDS: [string, RegExp][] = [
  ["Subscriptions", /netflix|spotify|apple\.com|itunes|google \*|google play|youtube|amazon prime|prime video|disney|openai|chatgpt|anthropic|claude|adobe|canva|microsoft|xbox|playstation|audible|now tv|dazn|patreon|notion|github|vercel|icloud|linkedin/i],
  ["Groceries", /tesco|sainsbury|asda|morrison|aldi|lidl|waitrose|co-?op|iceland|m&s food|marks.*spencer simply food|ocado|farmfoods|spar\b|costco|booker|supermarket/i],
  ["Eating out", /mcdonald|kfc|burger king|nando|greggs|starbucks|costa|pret|caffe nero|subway|domino|pizza|deliveroo|just ?eat|uber \*?eats|wagamama|five guys|restaurant|cafe|coffee|grill|kebab/i],
  ["Transport", /uber(?! \*?eats)|bolt|trainline|national rail|tfl|west midlands|wmt|nx bus|stagecoach|arriva|shell|bp |esso|texaco|petrol|parking|ncp|ringgo|dvla|avanti|crosscountry|lner|gwr|ryanair|easyjet|british airways|heathrow|taxi/i],
  ["Health and gym", /gym|crossfit|puregym|the gym|david lloyd|nuffield|boots|superdrug|pharmacy|dentist|optician|myprotein|physio/i],
  ["Bills", /council tax|british gas|octopus|\beon\b|e\.on|\bedf\b|\bovo\b|scottish power|severn trent|thames water|water\b|virgin media|bt group|\bbt\b|\bsky\b|vodafone|ee limited|\bee\b|\bo2\b|\bthree\b|giffgaff|tv licen|insurance|admiral|aviva|direct line|\brent\b|mortgage|letting/i],
  ["Shopping", /amazon|amzn|ebay|argos|primark|\bnext\b|h&m|zara|ikea|currys|john lewis|tk ?maxx|b&m|home bargains|the range|wilko|asos|shein|temu|apple store|jd sports|sports direct/i],
];

/** Picks a category. The user's own rules win; then the bank's code; then keywords. */
export function guessCategory(
  description: string,
  merchant: string,
  amount: number,
  txType: string | null,
  rules: Map<string, string>,
): string {
  const own = rules.get(merchant.toLowerCase());
  if (own) return own;
  const code = (txType ?? "").toUpperCase();
  if (code === "CPT") return "Cash";
  if (code === "TFR") return "Transfers";
  if (amount > 0) return /refund/i.test(description) ? "Shopping" : "Income";
  for (const [cat, re] of KEYWORDS) if (re.test(description)) return cat;
  if (code === "DD" || code === "SO") return "Bills";
  if (code === "FPO" || code === "BP") return "Transfers";
  return "Other";
}

type Layout = {
  date: number;
  desc: number;
  type: number;
  debit: number;
  credit: number;
  amount: number;
  balance: number;
};

function findLayout(header: string[]): Layout | null {
  const h = header.map((x) => x.trim().toLowerCase());
  const find = (...names: RegExp[]) => h.findIndex((x) => names.some((n) => n.test(x)));
  const l: Layout = {
    date: find(/^(transaction )?date$/, /^date/, /posted/),
    desc: find(/description/, /details/, /narrative/, /^payee$/, /^name$/, /reference/),
    type: find(/^(transaction )?type$/),
    debit: find(/debit/, /money out/, /paid out/, /withdrawal/, /^out$/),
    credit: find(/credit/, /money in/, /paid in/, /deposit/, /^in$/),
    amount: find(/^amount/, /^value$/),
    balance: find(/balance/),
  };
  if (l.date < 0 || l.desc < 0) return null;
  if (l.amount < 0 && l.debit < 0 && l.credit < 0) return null;
  return l;
}

/**
 * Reads a bank statement CSV. Built for Lloyds (Transaction Date, Transaction Type, Sort Code,
 * Account Number, Transaction Description, Debit Amount, Credit Amount, Balance) and also
 * works with most UK banks' Date / Description / Amount or Money in / Money out files.
 * Sort codes and account numbers are read past and never kept.
 */
export function parseStatement(text: string): { rows: ParsedTx[]; error?: string } {
  const all = parseCsv(text);
  const headerAt = all.findIndex((r) => findLayout(r) !== null);
  if (headerAt < 0) {
    return { rows: [], error: "This file does not look like a bank statement. Download it from your bank as CSV and try again." };
  }
  const l = findLayout(all[headerAt])!;
  const rows: ParsedTx[] = [];
  for (const r of all.slice(headerAt + 1)) {
    const day = toIsoDate(r[l.date] ?? "");
    const description = (r[l.desc] ?? "").trim().replace(/\s{2,}/g, " ");
    if (!day || !description) continue;
    let amount: number | null = null;
    if (l.amount >= 0) amount = num(r[l.amount]);
    else {
      const d = num(r[l.debit]);
      const c = num(r[l.credit]);
      if (d != null || c != null) amount = (c ?? 0) - Math.abs(d ?? 0);
    }
    if (amount == null || amount === 0) continue;
    const tx_type = l.type >= 0 ? (r[l.type] ?? "").trim().toUpperCase() || null : null;
    rows.push({
      day,
      description: description.slice(0, 200),
      merchant: cleanMerchant(description),
      amount: Math.round(amount * 100) / 100,
      tx_type,
      balance: l.balance >= 0 ? num(r[l.balance]) : null,
    });
  }
  if (!rows.length) return { rows, error: "No transactions found in this file." };
  return { rows };
}

/**
 * A fingerprint for each line, so uploading an overlapping statement never adds a line twice.
 * Two identical lines on the same day (two coffees) stay separate through the count.
 */
export function hashRows(account: string, rows: ParsedTx[]): string[] {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    const base = `${account.toLowerCase()}|${r.day}|${r.description}|${r.amount.toFixed(2)}|${r.balance ?? ""}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return createHash("sha256").update(`${base}|${n}`).digest("hex").slice(0, 40);
  });
}

export type Sub = { merchant: string; amount: number; last: string; count: number; category: string };

/**
 * Finds payments that repeat: the same shop, in at least 2 different months, about a month apart,
 * with amounts within 15% of each other.
 */
export function findSubscriptions(txs: { merchant: string; amount: number; day: string; category: string }[]): Sub[] {
  const by = new Map<string, { amount: number; day: string; category: string }[]>();
  for (const t of txs) {
    if (t.amount >= 0 || t.category === "Transfers" || t.category === "Cash") continue;
    const list = by.get(t.merchant) ?? [];
    list.push(t);
    by.set(t.merchant, list);
  }
  const subs: Sub[] = [];
  for (const [merchant, list] of by) {
    if (list.length < 2) continue;
    list.sort((a, b) => a.day.localeCompare(b.day));
    const months = new Set(list.map((t) => t.day.slice(0, 7)));
    if (months.size < 2) continue;
    const last = list[list.length - 1];
    const prev = list[list.length - 2];
    const gap = (Date.parse(last.day) - Date.parse(prev.day)) / 86_400_000;
    const a = Math.abs(last.amount);
    const b = Math.abs(prev.amount);
    if (gap < 25 || gap > 35) continue;
    if (Math.abs(a - b) > 0.15 * Math.max(a, b)) continue;
    subs.push({ merchant, amount: a, last: last.day, count: list.length, category: last.category });
  }
  return subs.sort((x, y) => y.amount - x.amount);
}
