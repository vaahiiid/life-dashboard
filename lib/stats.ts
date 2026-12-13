import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, addMonths, londonToday } from "./dates";
import { isoWeekday, WEEKDAY_SHORT } from "./habits";

export const PRESETS = [
  { key: "week", label: "This week" },
  { key: "7d", label: "Last 7 days" },
  { key: "month", label: "This month" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 3 months" },
  { key: "year", label: "This year" },
  { key: "365d", label: "Last 12 months" },
  { key: "all", label: "All time" },
] as const;

export type Range = { key: string; from: string; to: string; label: string; days: number; prevFrom: string; prevTo: string };

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000) + 1;
}

/** Works out the date range from the address bar. The previous period is the same length, just before. */
export function resolveRange(p: { range?: string; from?: string; to?: string }, firstDay: string | null): Range {
  const today = londonToday();
  let key = p.range ?? "30d";
  let from: string;
  let to = today;
  if (key === "custom" && p.from && p.to && ISO.test(p.from) && ISO.test(p.to)) {
    from = p.from <= p.to ? p.from : p.to;
    to = p.from <= p.to ? p.to : p.from;
    if (to > today) to = today;
  } else {
    if (!PRESETS.some((x) => x.key === key)) key = "30d";
    from =
      key === "week" ? addDays(today, 1 - isoWeekday(today))
      : key === "7d" ? addDays(today, -6)
      : key === "month" ? `${today.slice(0, 7)}-01`
      : key === "90d" ? addDays(today, -89)
      : key === "year" ? `${today.slice(0, 4)}-01-01`
      : key === "365d" ? addDays(today, -364)
      : key === "all" ? (firstDay && firstDay < today ? firstDay : addDays(today, -29))
      : addDays(today, -29);
  }
  if (from > to) from = to;
  const days = daysBetween(from, to);
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -(days - 1));
  const label = key === "custom" ? "Custom dates" : PRESETS.find((x) => x.key === key)!.label;
  return { key, from, to, label, days, prevFrom, prevTo };
}

/** Reads every row, 1000 at a time (the database sends at most 1000 per request). */
export async function all<T>(build: (lo: number, hi: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let lo = 0; lo < 200_000; lo += 1000) {
    const { data, error } = await build(lo, lo + 999);
    if (error || !data) break;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

type Day = {
  water: number;
  caffeine: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fibre: number;
  sugar: number;
  salt: number;
  foodLogged: boolean;
  drinkLogged: boolean;
  gym: number; // sessions done
  gymMin: number;
  gymPlanned: number;
  habitDue: number;
  habitDone: number;
  tasksDone: number;
};

function emptyDay(): Day {
  return { water: 0, caffeine: 0, kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0, sugar: 0, salt: 0, foodLogged: false, drinkLogged: false, gym: 0, gymMin: 0, gymPlanned: 0, habitDue: 0, habitDone: 0, tasksDone: 0 };
}

export type HabitStat = { id: string; title: string; due: number; done: number; best: number };

export type Summary = {
  days: number;
  waterAvg: number;
  waterGoalDays: number;
  drinkDays: number;
  caffeineAvg: number;
  kcalAvg: number;
  proteinAvg: number;
  carbsAvg: number;
  fatAvg: number;
  fibreAvg: number;
  sugarAvg: number;
  saltAvg: number;
  proteinGoalDays: number;
  foodDays: number;
  kcalInGoalDays: number;
  gym: number;
  gymMin: number;
  gymPlanned: number;
  habitPct: number | null;
  habitDone: number;
  tasksDone: number;
  income: number;
  bills: number;
  bankIn: number;
  bankOut: number;
  shopping: number;
  applications: number;
  interviews: number;
  bestGymStreakWeeks: number;
};

export type Bucket = { label: string; title: string; from: string; to: string; water: number; kcal: number | null; protein: number | null; gym: number; habitPct: number | null; tasks: number; spend: number };

export type Insights = {
  cur: Summary;
  prev: Summary;
  buckets: Bucket[];
  bucketUnit: "day" | "week" | "month";
  habits: HabitStat[];
  gymVsRest: { gymDays: number; restDays: number; kcalGym: number | null; kcalRest: number | null; waterGym: number | null; waterRest: number | null; proteinGym: number | null; proteinRest: number | null; habitGym: number | null; habitRest: number | null };
  weekdays: { name: string; water: number | null; kcal: number | null; gym: number; tasks: number }[];
  goals: { water: number; kcal: number; protein: number; fibre: number; salt: number };
  firstDay: string | null;
};

/** The earliest day anything was logged, for "All time". */
export async function firstLoggedDay(db: SupabaseClient): Promise<string | null> {
  const picks = await Promise.all([
    db.from("drink_logs").select("day").order("day").limit(1),
    db.from("food_logs").select("day").order("day").limit(1),
    db.from("workouts").select("day").order("day").limit(1),
    db.from("habit_checks").select("day").order("day").limit(1),
    db.from("money_items").select("due_date").not("due_date", "is", null).order("due_date").limit(1),
    db.from("bank_transactions").select("day").order("day").limit(1),
    db.from("shopping_trips").select("day").order("day").limit(1),
  ]);
  const days = picks.flatMap((r) => (r.data ?? []).map((x) => (x as { day?: string; due_date?: string }).day ?? (x as { due_date?: string }).due_date)).filter(Boolean) as string[];
  return days.length ? days.sort()[0] : null;
}

export async function loadInsights(db: SupabaseClient, r: Range): Promise<Insights> {
  const lo = r.prevFrom;
  const hi = r.to;
  const hiNext = addDays(hi, 1);
  const [profile, drinks, foods, workouts, habits, checks, tasks, money, bank, trips, jobs] = await Promise.all([
    db.from("profiles").select("water_goal_ml,calorie_goal,protein_goal_g,fibre_goal_g,salt_limit_g").maybeSingle(),
    all<{ day: string; water_ml: number; caffeine_mg: number; kcal: number }>((a, b) => db.from("drink_logs").select("day,water_ml,caffeine_mg,kcal").gte("day", lo).lte("day", hi).order("day").range(a, b)),
    all<{ day: string; kcal: number; protein_g: number; carbs_g: number; fat_g: number; fibre_g: number; sugar_g: number; salt_g: number }>((a, b) => db.from("food_logs").select("day,kcal,protein_g,carbs_g,fat_g,fibre_g,sugar_g,salt_g").gte("day", lo).lte("day", hi).order("day").range(a, b)),
    all<{ day: string; done: boolean; duration_min: number | null }>((a, b) => db.from("workouts").select("day,done,duration_min").gte("day", lo).lte("day", hi).order("day").range(a, b)),
    db.from("habits").select("id,title,weekdays,archived,created_at,times_per_week").order("created_at"),
    all<{ habit_id: string; day: string; status: string }>((a, b) => db.from("habit_checks").select("habit_id,day,status").gte("day", lo).lte("day", hi).order("day").range(a, b)),
    all<{ done_at: string }>((a, b) => db.from("tasks").select("done_at").eq("status", "done").gte("done_at", `${lo}T00:00:00Z`).lt("done_at", `${hiNext}T01:00:00Z`).order("done_at").range(a, b)),
    all<{ kind: string; amount_gbp: number; due_date: string }>((a, b) => db.from("money_items").select("kind,amount_gbp,due_date").gte("due_date", lo).lte("due_date", hi).order("due_date").range(a, b)),
    all<{ day: string; amount: number; category: string }>((a, b) => db.from("bank_transactions").select("day,amount,category").gte("day", lo).lte("day", hi).order("day").range(a, b)),
    all<{ day: string; receipt_total: number | null; shopping_items: { price: number }[] }>((a, b) => db.from("shopping_trips").select("day,receipt_total,shopping_items(price)").gte("day", lo).lte("day", hi).order("day").range(a, b)),
    all<{ applied_on: string | null; stage: string; created_at: string }>((a, b) => db.from("job_applications").select("applied_on,stage,created_at").range(a, b)),
  ]);

  const goals = {
    water: Number(profile.data?.water_goal_ml ?? 2000),
    kcal: Number(profile.data?.calorie_goal ?? 2000),
    protein: Number(profile.data?.protein_goal_g ?? 0),
    fibre: Number(profile.data?.fibre_goal_g ?? 30),
    salt: Number(profile.data?.salt_limit_g ?? 6),
  };

  // One row per day across both periods.
  const map = new Map<string, Day>();
  const day = (d: string) => {
    let v = map.get(d);
    if (!v) map.set(d, (v = emptyDay()));
    return v;
  };
  for (const x of drinks) {
    const v = day(x.day);
    v.water += Number(x.water_ml);
    v.caffeine += Number(x.caffeine_mg);
    v.kcal += Number(x.kcal);
    v.drinkLogged = true;
  }
  for (const x of foods) {
    const v = day(x.day);
    v.kcal += Number(x.kcal);
    v.protein += Number(x.protein_g);
    v.carbs += Number(x.carbs_g ?? 0);
    v.fat += Number(x.fat_g ?? 0);
    v.fibre += Number(x.fibre_g ?? 0);
    v.sugar += Number(x.sugar_g ?? 0);
    v.salt += Number(x.salt_g ?? 0);
    v.foodLogged = true;
  }
  for (const w of workouts) {
    const v = day(w.day);
    v.gymPlanned++;
    if (w.done) {
      v.gym++;
      v.gymMin += Number(w.duration_min ?? 0);
    }
  }
  const habitRows = (habits.data ?? []) as { id: string; title: string; weekdays: number[]; archived: boolean; created_at: string; times_per_week: number | null }[];
  const checked = new Set(checks.filter((c) => c.status === "done").map((c) => `${c.habit_id}|${c.day}`));
  const skipped = new Set(checks.filter((c) => c.status === "skip").map((c) => `${c.habit_id}|${c.day}`));
  const londonDay = (iso: string) => londonToday(new Date(iso));
  for (const t of tasks) if (t.done_at) day(londonDay(t.done_at)).tasksDone++;

  // Habits: a habit counts as due on its weekdays from the day it was created.
  const allDays: string[] = [];
  for (let d = lo; d <= hi; d = addDays(d, 1)) allDays.push(d);
  for (const h of habitRows) {
    const start = londonDay(h.created_at);
    for (const d of allDays) {
      if (d < start) continue;
      const done = checked.has(`${h.id}|${d}`);
      if (h.archived && !done) continue;
      if (!done && (skipped.has(`${h.id}|${d}`) || h.times_per_week)) continue; // rest days and "X a week" habits don't count as missed
      if (!h.weekdays.includes(isoWeekday(d)) && !done) continue;
      const v = day(d);
      v.habitDue++;
      if (done) v.habitDone++;
    }
  }

  const inRange = (d: string, a: string, b: string) => d >= a && d <= b;
  const summarise = (a: string, b: string): Summary => {
    const ds: Day[] = [];
    for (let d = a; d <= b; d = addDays(d, 1)) ds.push(map.get(d) ?? emptyDay());
    const drinkDays = ds.filter((x) => x.drinkLogged);
    const foodDays = ds.filter((x) => x.foodLogged);
    const sum = <K extends keyof Day>(list: Day[], k: K) => list.reduce((s, x) => s + Number(x[k]), 0);
    const habitDue = sum(ds, "habitDue");
    const moneyIn = money.filter((m) => inRange(m.due_date, a, b));
    const bankIn = bank.filter((t) => inRange(t.day, a, b) && t.category !== "Transfers");
    // Longest run of weeks with at least one session.
    let best = 0;
    let run = 0;
    for (let w = addDays(a, 1 - isoWeekday(a)); w <= b; w = addDays(w, 7)) {
      let has = false;
      for (let k = 0; k < 7; k++) if ((map.get(addDays(w, k))?.gym ?? 0) > 0) has = true;
      run = has ? run + 1 : 0;
      best = Math.max(best, run);
    }
    const jobsIn = jobs.filter((j) => {
      const d = j.applied_on ?? londonDay(j.created_at);
      return inRange(d, a, b);
    });
    return {
      days: ds.length,
      waterAvg: drinkDays.length ? sum(drinkDays, "water") / drinkDays.length : 0,
      waterGoalDays: ds.filter((x) => x.water >= goals.water).length,
      drinkDays: drinkDays.length,
      caffeineAvg: drinkDays.length ? sum(drinkDays, "caffeine") / drinkDays.length : 0,
      kcalAvg: foodDays.length ? sum(foodDays, "kcal") / foodDays.length : 0,
      proteinAvg: foodDays.length ? sum(foodDays, "protein") / foodDays.length : 0,
      carbsAvg: foodDays.length ? sum(foodDays, "carbs") / foodDays.length : 0,
      fatAvg: foodDays.length ? sum(foodDays, "fat") / foodDays.length : 0,
      fibreAvg: foodDays.length ? sum(foodDays, "fibre") / foodDays.length : 0,
      sugarAvg: foodDays.length ? sum(foodDays, "sugar") / foodDays.length : 0,
      saltAvg: foodDays.length ? sum(foodDays, "salt") / foodDays.length : 0,
      proteinGoalDays: goals.protein ? foodDays.filter((x) => x.protein >= goals.protein).length : 0,
      foodDays: foodDays.length,
      kcalInGoalDays: foodDays.filter((x) => x.kcal <= goals.kcal).length,
      gym: sum(ds, "gym"),
      gymMin: sum(ds, "gymMin"),
      gymPlanned: sum(ds, "gymPlanned"),
      habitPct: habitDue ? Math.round((sum(ds, "habitDone") / habitDue) * 100) : null,
      habitDone: sum(ds, "habitDone"),
      tasksDone: sum(ds, "tasksDone"),
      income: moneyIn.filter((m) => m.kind === "income").reduce((s, m) => s + Number(m.amount_gbp), 0),
      bills: moneyIn.filter((m) => m.kind !== "income").reduce((s, m) => s + Number(m.amount_gbp), 0),
      bankIn: bankIn.filter((t) => t.amount > 0).reduce((s, t) => s + Number(t.amount), 0),
      bankOut: bankIn.filter((t) => t.amount < 0).reduce((s, t) => s - Number(t.amount), 0),
      shopping: trips.filter((t) => inRange(t.day, a, b)).reduce((s, t) => s + (t.shopping_items?.length ? t.shopping_items.reduce((x, i) => x + Number(i.price), 0) : Number(t.receipt_total ?? 0)), 0),
      applications: jobsIn.length,
      interviews: jobsIn.filter((j) => ["interview", "offer"].includes(j.stage)).length,
      bestGymStreakWeeks: best,
    };
  };

  // Chart buckets: days for up to 2 months, weeks up to ~13 months, months beyond.
  const unit: Insights["bucketUnit"] = r.days <= 62 ? "day" : r.days <= 400 ? "week" : "month";
  const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  const buckets: Bucket[] = [];
  let start = unit === "week" ? addDays(r.from, 1 - isoWeekday(r.from)) : unit === "month" ? `${r.from.slice(0, 7)}-01` : r.from;
  while (start <= r.to) {
    const next = unit === "day" ? addDays(start, 1) : unit === "week" ? addDays(start, 7) : addMonths(start, 1);
    const a = start < r.from ? r.from : start;
    const end = addDays(next, -1);
    const b = end > r.to ? r.to : end;
    const ds: Day[] = [];
    for (let d = a; d <= b; d = addDays(d, 1)) ds.push(map.get(d) ?? emptyDay());
    const drank = ds.filter((x) => x.drinkLogged);
    const ate = ds.filter((x) => x.foodLogged);
    const due = ds.reduce((s, x) => s + x.habitDue, 0);
    const spend =
      bank.filter((t) => inRange(t.day, a, b) && t.amount < 0 && t.category !== "Transfers").reduce((s, t) => s - Number(t.amount), 0) ||
      trips.filter((t) => inRange(t.day, a, b)).reduce((s, t) => s + (t.shopping_items?.length ? t.shopping_items.reduce((x, i) => x + Number(i.price), 0) : Number(t.receipt_total ?? 0)), 0);
    buckets.push({
      label: unit === "day" ? (r.days <= 7 ? WEEKDAY_SHORT[isoWeekday(a) - 1] : fmt(a, { day: "numeric" })) : unit === "week" ? fmt(a, { day: "numeric", month: "short" }) : fmt(a, { month: "short" }),
      title: unit === "day" ? fmt(a, { weekday: "short", day: "numeric", month: "short" }) : `${fmt(a, { day: "numeric", month: "short" })} to ${fmt(b, { day: "numeric", month: "short", year: "numeric" })}`,
      from: a,
      to: b,
      water: drank.length ? drank.reduce((s, x) => s + x.water, 0) / drank.length : 0,
      kcal: ate.length ? ate.reduce((s, x) => s + x.kcal, 0) / ate.length : null,
      protein: ate.length ? ate.reduce((s, x) => s + x.protein, 0) / ate.length : null,
      gym: ds.reduce((s, x) => s + x.gym, 0),
      habitPct: due ? Math.round((ds.reduce((s, x) => s + x.habitDone, 0) / due) * 100) : null,
      tasks: ds.reduce((s, x) => s + x.tasksDone, 0),
      spend,
    });
    start = next;
  }

  // Per habit, in the chosen range.
  const habitStats: HabitStat[] = habitRows
    .map((h) => {
      let due = 0;
      let done = 0;
      let best = 0;
      let run = 0;
      const startH = londonDay(h.created_at);
      for (let d = r.from; d <= r.to; d = addDays(d, 1)) {
        const isDone = checked.has(`${h.id}|${d}`);
        const scheduled = d >= startH && h.weekdays.includes(isoWeekday(d));
        if (scheduled || isDone) {
          if (scheduled) due++;
          if (isDone) done++;
          if (scheduled) {
            run = isDone ? run + 1 : 0;
            best = Math.max(best, run);
          }
        }
      }
      return { id: h.id, title: h.title, due, done, best, archived: h.archived };
    })
    .filter((h) => h.due > 0 || h.done > 0)
    .map(({ archived: _a, ...h }) => {
      void _a;
      return h;
    });

  // Gym days against the other days, in the chosen range.
  const cur: Day[] = [];
  const curDates: string[] = [];
  for (let d = r.from; d <= r.to; d = addDays(d, 1)) {
    cur.push(map.get(d) ?? emptyDay());
    curDates.push(d);
  }
  const avg = (list: Day[], f: (x: Day) => number, only: (x: Day) => boolean) => {
    const l = list.filter(only);
    return l.length ? l.reduce((s, x) => s + f(x), 0) / l.length : null;
  };
  const g = cur.filter((x) => x.gym > 0);
  const rest = cur.filter((x) => x.gym === 0);
  const gymVsRest = {
    gymDays: g.length,
    restDays: rest.length,
    kcalGym: avg(g, (x) => x.kcal, (x) => x.foodLogged),
    kcalRest: avg(rest, (x) => x.kcal, (x) => x.foodLogged),
    proteinGym: avg(g, (x) => x.protein, (x) => x.foodLogged),
    proteinRest: avg(rest, (x) => x.protein, (x) => x.foodLogged),
    waterGym: avg(g, (x) => x.water, (x) => x.drinkLogged),
    waterRest: avg(rest, (x) => x.water, (x) => x.drinkLogged),
    habitGym: (() => {
      const due = g.reduce((s, x) => s + x.habitDue, 0);
      return due ? Math.round((g.reduce((s, x) => s + x.habitDone, 0) / due) * 100) : null;
    })(),
    habitRest: (() => {
      const due = rest.reduce((s, x) => s + x.habitDue, 0);
      return due ? Math.round((rest.reduce((s, x) => s + x.habitDone, 0) / due) * 100) : null;
    })(),
  };

  const weekdays = WEEKDAY_SHORT.map((name, i) => {
    const list = cur.filter((_, k) => isoWeekday(curDates[k]) === i + 1);
    return {
      name,
      water: avg(list, (x) => x.water, (x) => x.drinkLogged),
      kcal: avg(list, (x) => x.kcal, (x) => x.foodLogged),
      gym: list.reduce((s, x) => s + x.gym, 0),
      tasks: list.reduce((s, x) => s + x.tasksDone, 0),
    };
  });

  return {
    cur: summarise(r.from, r.to),
    prev: summarise(r.prevFrom, r.prevTo),
    buckets,
    bucketUnit: unit,
    habits: habitStats,
    gymVsRest,
    weekdays,
    goals,
    firstDay: null,
  };
}
