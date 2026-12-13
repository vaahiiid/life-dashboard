import Link from "next/link";
import { ArrowRight, Bell, BookOpen, CalendarClock, CheckCircle2, Dumbbell, Flame, Plus, Sparkles, Trophy, Video } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { syncCalendars } from "@/lib/calendar";
import { after } from "next/server";
import { formatDay, formatTime } from "@/lib/dates";
import { AREA_LABELS } from "@/lib/areas";
import { loadInsights } from "@/lib/insights";
import { loadDrinkDay, loadDrinkSizes, loadDrinkTypes, loadRecentDrinks } from "@/lib/drinks";
import { loadFoodDay, loadFoods } from "@/lib/food";
import { FoodPanel } from "@/components/food-panel";
import { KIND_EMOJI, loadUpcoming, whenText, yearsText } from "@/lib/events";
import { DrinkTracker } from "@/components/drinks/tracker";
import { londonToday } from "@/lib/dates";
import { addTask, completeTask } from "./actions";
import { toggleHabit } from "./habits/actions";
import { toggleWorkout } from "./workouts/actions";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress, ScoreRing } from "@/components/ui/progress";

export const dynamic = "force-dynamic";

const LINES = [
  "Early start, clear head. Today is yours to shape.",
  "One focused step at a time. Small wins add up.",
  "Discipline is choosing what you want most over what you want now.",
  "Progress, not perfection. Show up and keep moving.",
  "Consistency beats intensity. Just be consistent today.",
  "Do the hard thing first; the rest of the day gets easier.",
  "Every rep, every task, every interview is a step forward.",
];

function greeting(now: Date) {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", hourCycle: "h23" }).format(now));
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function minutesUntil(iso: string, now: Date) {
  return Math.round((new Date(iso).getTime() - now.getTime()) / 60000);
}

const TONE: Record<string, string> = { warn: "var(--c-jobs)", info: "var(--c-work)", good: "var(--c-health)" };

export default async function TodayPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  // Calendar refresh (at most every 10 minutes) runs after the page is sent, so it never slows Today down.
  if (userId) after(() => syncCalendars(supabase, userId));
  const now = new Date();
  const [d, drinkTypes, drinks, foods, food, events, drinkSizes, recentDrinks] = await Promise.all([loadInsights(supabase, now), loadDrinkTypes(supabase), loadDrinkDay(supabase, londonToday(now)), loadFoods(supabase), loadFoodDay(supabase, londonToday(now)), loadUpcoming(supabase, londonToday(now)), loadDrinkSizes(supabase), loadRecentDrinks(supabase, londonToday(now))]);
  const comingUp = events.upcoming.filter((u) => u.daysUntil <= 30).slice(0, 4);
  const dayOfYear = Math.floor((Date.parse(`${d.today}T00:00:00Z`) - Date.parse(`${d.today.slice(0, 4)}-01-01T00:00:00Z`)) / 86_400_000);
  const next = d.nextMeeting;
  const mins = next ? minutesUntil(next.starts_at, now) : 0;

  return (
    <div className="flex flex-col gap-5">
      {/* MOTIVATION */}
      <section className="relative overflow-hidden rounded-2xl p-6 text-white shadow-sm md:p-8" style={{ background: "linear-gradient(135deg, #465fff 0%, #7a5af8 60%, #ee46bc 100%)" }}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-xl">
            <p className="text-sm font-medium text-white/80">{formatDay(d.today)}</p>
            <h1 className="mt-1 mb-2 text-3xl font-bold tracking-tight md:text-4xl">
              {greeting(now)}
              {d.name ? `, ${d.name}` : ""}
            </h1>
            <p className="text-white/90">{LINES[dayOfYear % LINES.length]}</p>
            <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-sm">
              <Trophy className="size-4" /> {d.win}
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-xl bg-white/15 p-3 backdrop-blur">
            <div className="text-white"><ScoreRing value={d.dayScore} size={76} color="#ffffff" label={`Today ${d.dayScore} percent done`} /></div>
            <div>
              <p className="text-xs uppercase tracking-wider text-white/75">Today</p>
              <p className="text-lg font-semibold">{d.todayDone} of {d.todayItems} done</p>
              {d.bestStreak > 0 && (
                <p className="flex items-center gap-1 text-sm text-white/90"><Flame className="size-4" /> {d.bestStreak}-day streak</p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* PROACTIVITY: next up + heads up */}
      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2"><CalendarClock className="size-5 text-primary" /> Next up</CardTitle>
              <CardDescription>{d.todaysMeetings.length} meeting{d.todaysMeetings.length === 1 ? "" : "s"} today</CardDescription>
            </div>
            {next && (
              <CardAction>
                <Badge color={mins <= 30 ? "var(--c-jobs)" : "var(--c-work)"}>{mins <= 0 ? "Now" : mins < 60 ? `In ${mins} min` : `In ${Math.floor(mins / 60)} h ${mins % 60} min`}</Badge>
              </CardAction>
            )}
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {next ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-l-4 border-primary bg-secondary/60 p-4">
                <div className="min-w-0">
                  <p className="text-lg font-semibold">{next.title}</p>
                  <p className="text-sm text-muted-foreground">{formatTime(next.starts_at)}{next.ends_at ? ` to ${formatTime(next.ends_at)}` : ""}</p>
                </div>
                {next.join_link && (
                  <Button asChild><a href={next.join_link} target="_blank" rel="noreferrer" className="text-primary-foreground"><Video /> Join</a></Button>
                )}
              </div>
            ) : (
              <p className="text-muted-foreground">No more meetings today.</p>
            )}
            {d.todaysMeetings.filter((m) => m.id !== next?.id && new Date(m.starts_at) > now).slice(0, 4).map((m) => (
              <div key={m.id} className="flex items-center gap-3 text-sm">
                <span className="w-12 tabular-nums text-muted-foreground">{formatTime(m.starts_at)}</span>
                <span className="flex-1 truncate">{m.title}</span>
                {m.join_link && <a href={m.join_link} target="_blank" rel="noreferrer" className="text-sm font-medium">Join</a>}
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2"><Bell className="size-5" style={{ color: "var(--c-jobs)" }} /> Heads up</CardTitle>
              <CardDescription>Things to sort before they slip</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {d.nudges.length === 0 ? (
              <p className="flex items-center gap-2 text-muted-foreground"><CheckCircle2 className="size-5" style={{ color: "var(--c-health)" }} /> All clear. Nice work.</p>
            ) : (
              <ul className="flex flex-col divide-y">
                {d.nudges.slice(0, 5).map((n, i) => (
                  <li key={i} className="flex items-center gap-3 py-2.5">
                    <span className="size-2.5 flex-none rounded-full" style={{ background: TONE[n.tone] }} />
                    <span className="flex-1 text-sm">{n.text}</span>
                    <Button asChild variant="outline" size="sm"><Link href={n.href} target={n.href.startsWith("http") ? "_blank" : undefined}>{n.action}</Link></Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* PERFORMANCE */}
      <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2"><span aria-hidden>🍽️</span> Calories</CardTitle>
            <CardDescription>Tap what you just ate</CardDescription>
          </div>
          <CardAction><Button asChild variant="ghost" size="sm"><Link href="/food">Add food <ArrowRight /></Link></Button></CardAction>
        </CardHeader>
        <CardContent>
          <FoodPanel compact foods={foods.filter((f) => !f.archived)} kcal={food.kcal} protein={food.protein} goal={food.goal} proteinGoal={food.proteinGoal} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2"><span aria-hidden>💧</span> Water and drinks</CardTitle>
            <CardDescription>Tap what you just drank</CardDescription>
          </div>
          <CardAction><Button asChild variant="ghost" size="sm"><Link href="/drinks/history">History <ArrowRight /></Link></Button></CardAction>
        </CardHeader>
        <CardContent>
          <DrinkTracker compact types={drinkTypes.filter((t) => !t.archived)} sizes={drinkSizes.filter((z) => !z.archived)} recent={recentDrinks} water={drinks.water} caffeine={drinks.caffeine} kcal={drinks.kcal} goal={drinks.goal} limit={drinks.limit} />
        </CardContent>
      </Card>
      </div>

      {comingUp.length > 0 && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2"><span aria-hidden>🎂</span> Coming up</CardTitle>
              <CardDescription>Birthdays and events in the next 30 days</CardDescription>
            </div>
            <CardAction><Button asChild variant="ghost" size="sm"><Link href="/events">All <ArrowRight /></Link></Button></CardAction>
          </CardHeader>
          <CardContent>
            <ul className="items">
              {comingUp.map((u) => (
                <li key={u.id}>
                  <span className="text-2xl" aria-hidden>{KIND_EMOJI[u.kind]}</span>
                  <Link href={`/events/${u.id}`} className="title grow">{u.title}<br /><span className="meta">{formatDay(u.date)}{yearsText(u) ? ` · ${yearsText(u)}` : ""}</span></Link>
                  <span className={`event-chip ${u.daysUntil === 0 ? "today" : u.daysUntil <= u.remind_days ? "soon" : ""}`}>{whenText(u)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2"><Sparkles className="size-5" style={{ color: "var(--c-learning)" }} /> This week</CardTitle>
            <CardDescription>Your scores by area, from what you tick off</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          {d.areas.map((a) => (
            <Link key={a.key} href={a.href} className="group flex flex-col gap-2 text-foreground no-underline">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-medium group-hover:underline">{a.label}</span>
                <span className="text-xl font-bold tabular-nums" style={{ color: a.color }}>{a.value}%</span>
              </div>
              <Progress value={a.value} color={a.color} />
              <span className="text-xs text-muted-foreground">{a.detail}</span>
            </Link>
          ))}
        </CardContent>
      </Card>

      {/* TODAY'S LIST */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Tasks for today</CardTitle>
              <CardDescription>{d.dueToday.length} open{d.overdue.length ? `, ${d.overdue.length} overdue` : ""}</CardDescription>
            </div>
            <CardAction><Button asChild variant="ghost" size="sm"><Link href="/tasks">All tasks <ArrowRight /></Link></Button></CardAction>
          </CardHeader>
          <CardContent>
            {d.dueToday.length === 0 ? (
              <p className="text-muted-foreground">Nothing due today.</p>
            ) : (
              <ul className="items">
                {d.dueToday.slice(0, 8).map((t) => (
                  <li key={t.id}>
                    <form action={completeTask}>
                      <input type="hidden" name="id" value={t.id} />
                      <button className="tick" aria-label="Mark done"></button>
                    </form>
                    <Link href={`/tasks/${t.id}`} className="title grow truncate">{t.title}</Link>
                    {t.priority === 1 && <Badge color="var(--destructive)">High</Badge>}
                    {t.due_date && t.due_date < d.today ? <Badge color="var(--c-jobs)">Overdue</Badge> : <span className="meta">{AREA_LABELS[t.area as keyof typeof AREA_LABELS]}</span>}
                  </li>
                ))}
              </ul>
            )}
            <form className="row" action={addTask}>
              <input name="title" placeholder="Add a task for today" required />
              <input type="hidden" name="area" value="personal" />
              <input type="hidden" name="due_date" value={d.today} />
              <Button type="submit" size="icon" aria-label="Add task"><Plus /></Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Habits and training</CardTitle>
              <CardDescription>Tick them off as you go</CardDescription>
            </div>
            <CardAction><Button asChild variant="ghost" size="sm"><Link href="/habits">Habits <ArrowRight /></Link></Button></CardAction>
          </CardHeader>
          <CardContent>
            {d.habitsToday.length + d.workoutsToday.length + d.learningToday.length === 0 ? (
              <p className="text-muted-foreground">Nothing planned. <Link href="/habits">Add a habit</Link> or <Link href="/workouts">plan a workout</Link>.</p>
            ) : (
              <ul className="items">
                {d.workoutsToday.map((w) => (
                  <li key={w.id}>
                    <form action={toggleWorkout}>
                      <input type="hidden" name="id" value={w.id} />
                      <input type="hidden" name="done" value={String(!w.done)} />
                      <button className="tick" aria-label={w.done ? "Mark not done" : "Mark done"}>{w.done ? "✓" : ""}</button>
                    </form>
                    <Dumbbell className="size-4 flex-none" style={{ color: "var(--c-health)" }} />
                    <span className="grow truncate">{w.kind === "crossfit" ? "CrossFit" : w.kind === "gym" ? "Gym" : "Workout"}{w.notes ? `: ${w.notes}` : ""}</span>
                    {w.duration_min && <span className="meta">{w.duration_min} min</span>}
                  </li>
                ))}
                {d.habitsToday.map((h) => (
                  <li key={h.id}>
                    <form action={toggleHabit}>
                      <input type="hidden" name="id" value={h.id} />
                      <input type="hidden" name="day" value={d.today} />
                      <input type="hidden" name="done" value={String(!h.done)} />
                      <button className="tick" aria-label={h.done ? "Mark not done" : "Mark done"}>{h.done ? "✓" : ""}</button>
                    </form>
                    <Flame className="size-4 flex-none" style={{ color: "var(--c-habits)" }} />
                    <span className="grow truncate">{h.title}</span>
                    {h.streak > 0 && <span className="meta">{h.streak} in a row</span>}
                    {h.link && <a href={h.link} target="_blank" rel="noreferrer" className="text-sm font-medium">Open</a>}
                  </li>
                ))}
                {d.learningToday.map((l) => (
                  <li key={l.id}>
                    <BookOpen className="ml-2 size-4 flex-none" style={{ color: "var(--c-learning)" }} />
                    <Link href={`/learning/${l.id}`} className="title grow truncate">{l.title}</Link>
                    <span className="meta">{l.progress_pct}%</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
