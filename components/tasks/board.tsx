"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AnimatePresence, LayoutGroup, motion, useMotionValue, useTransform } from "motion/react";
import { toast, Toaster } from "sonner";
import confetti from "canvas-confetti";
import { CalendarDays, Check, ChevronRight, Flag, Inbox, Moon, NotebookText, Plus, Settings2, Sun, Sunrise, Bell } from "lucide-react";
import { createTask, patchTask, setDone } from "@/app/tasks/actions";
import { dueLabel, parseQuickAdd, type Category, type Task } from "@/lib/tasks";
import { addDays, londonToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { CategorySheet, TaskSheet } from "./sheets";

type View = "today" | "upcoming" | "anytime" | "someday" | "done";
const VIEWS: { id: View; label: string; icon: typeof Sun; color: string }[] = [
  { id: "today", label: "Today", icon: Sun, color: "#f79009" },
  { id: "upcoming", label: "Upcoming", icon: CalendarDays, color: "#ee46bc" },
  { id: "anytime", label: "Anytime", icon: Inbox, color: "#0ba5ec" },
  { id: "someday", label: "Someday", icon: Moon, color: "#7a5af8" },
  { id: "done", label: "Done", icon: Check, color: "#12b76a" },
];

const londonDay = (iso: string) => londonToday(new Date(iso));

export function TaskBoard({ initialTasks, initialCategories, goals, today, initialOpen = null }: { initialTasks: Task[]; initialCategories: Category[]; goals: { id: string; title: string }[]; today: string; initialOpen?: string | null }) {
  const [tasks, setTasks] = useState(initialTasks);
  const [cats, setCats] = useState(initialCategories);
  useEffect(() => setTasks(initialTasks), [initialTasks]);
  useEffect(() => setCats(initialCategories), [initialCategories]);

  const [view, setView] = useState<View>("today");
  const [filter, setFilter] = useState<string>("all");
  const [openId, setOpenId] = useState<string | null>(initialOpen);
  const [catsOpen, setCatsOpen] = useState(false);
  const [, start] = useTransition();

  const active = cats.filter((c) => !c.archived);
  const catById = useMemo(() => new Map(cats.map((c) => [c.id, c])), [cats]);
  const inFilter = (t: Task) => filter === "all" || (filter === "none" ? !t.category_id : t.category_id === filter);

  const open = tasks.filter((t) => t.status !== "done");
  const buckets = {
    today: open.filter((t) => !t.someday && t.due_date && t.due_date <= today),
    upcoming: open.filter((t) => !t.someday && t.due_date && t.due_date > today),
    anytime: open.filter((t) => !t.someday && !t.due_date),
    someday: open.filter((t) => t.someday),
    done: tasks.filter((t) => t.status === "done"),
  };
  const doneToday = buckets.done.filter((t) => t.done_at && londonDay(t.done_at) === today);
  const todayTotal = buckets.today.length + doneToday.length;

  function update(id: string, change: Partial<Task>) {
    setTasks((list) => list.map((t) => (t.id === id ? { ...t, ...change } : t)));
  }

  function complete(t: Task, done: boolean) {
    update(t.id, done ? { status: "done", done_at: new Date().toISOString() } : { status: "todo", done_at: null });
    navigator.vibrate?.(done ? 25 : 10);
    start(() => setDone(t.id, done));
    if (done) {
      const leftToday = buckets.today.filter((x) => x.id !== t.id).length;
      if (view === "today" && leftToday === 0 && buckets.today.some((x) => x.id === t.id)) {
        confetti({ particleCount: 110, spread: 75, origin: { y: 0.35 }, colors: ["#12b76a", "#465fff", "#f79009", "#ee46bc"] });
        toast.success("Everything for today is done. Brilliant!");
      } else {
        toast(`Done: ${t.title}`, { action: { label: "Undo", onClick: () => complete(t, false) } });
      }
    }
  }

  function move(t: Task, due: string | null, someday = false) {
    const before = { due_date: t.due_date, someday: t.someday };
    update(t.id, { due_date: due, someday });
    start(() => patchTask(t.id, someday ? { someday: true } : { due, someday: false }));
    toast(`Moved to ${someday ? "Someday" : due ? dueLabel(due, today) : "Anytime"}`, {
      action: { label: "Undo", onClick: () => { update(t.id, before); start(() => patchTask(t.id, before.someday ? { someday: true } : { due: before.due_date, someday: false })); } },
    });
  }

  // Keyboard: N to add a task
  const addRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.key.toLowerCase() === "n" && !e.metaKey && !e.ctrlKey && tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
        e.preventDefault();
        addRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const list = buckets[view].filter(inFilter);
  const openTask = tasks.find((t) => t.id === openId) ?? null;
  const pct = todayTotal ? doneToday.length / todayTotal : 0;

  return (
    <div className="tasks-app">
      <Toaster position="bottom-center" richColors closeButton offset={90} />

      {/* Header: today's progress */}
      <div className="relative mb-4 overflow-hidden rounded-3xl p-5 text-white shadow-lg" style={{ background: "linear-gradient(135deg,#465fff 0%,#7a5af8 55%,#ee46bc 100%)" }}>
        <motion.span className="absolute -right-10 -top-10 size-40 rounded-full bg-white/10" animate={{ scale: [1, 1.1, 1] }} transition={{ duration: 5, repeat: Infinity }} />
        <div className="relative flex items-center gap-4">
          <div className="relative size-20 flex-none">
            <svg viewBox="0 0 36 36" className="size-full -rotate-90">
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,.25)" strokeWidth="3.4" />
              <motion.circle cx="18" cy="18" r="15.5" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" initial={false} animate={{ strokeDasharray: `${pct * 97.4} 97.4` }} transition={{ type: "spring", stiffness: 70, damping: 15 }} />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-lg font-bold tabular-nums">{Math.round(pct * 100)}%</span>
          </div>
          <div className="min-w-0">
            <p className="text-sm text-white/80">{new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${today}T12:00:00Z`))}</p>
            <p className="text-2xl font-bold leading-tight">{todayTotal === 0 ? "Nothing planned today" : buckets.today.length === 0 ? "All done for today 🎉" : `${doneToday.length} of ${todayTotal} done today`}</p>
            <p className="text-sm text-white/80">{buckets.today.filter((t) => t.due_date! < today).length > 0 ? `${buckets.today.filter((t) => t.due_date! < today).length} overdue · ` : ""}{buckets.upcoming.length} coming up · {buckets.anytime.length} anytime</p>
          </div>
        </div>
      </div>

      <QuickAdd inputRef={addRef} cats={active} view={view} filter={filter} today={today} onAdd={(t) => setTasks((l) => [t, ...l])} onSaved={(tmp, id) => setTasks((l) => l.map((x) => (x.id === tmp ? { ...x, id } : x)))} />

      {/* Views */}
      <LayoutGroup id="views">
        <div className="no-scrollbar -mx-1 mt-4 flex gap-1 overflow-x-auto px-1 pb-1">
          {VIEWS.map((v) => {
            const on = view === v.id;
            const n = buckets[v.id].filter(inFilter).length;
            return (
              <button key={v.id} type="button" data-variant="ghost" onClick={() => setView(v.id)} className={cn("relative flex flex-none items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium", on ? "text-white" : "text-muted-foreground hover:text-foreground")}>
                {on && <motion.span layoutId="view-on" className="absolute inset-0 rounded-full shadow-sm" style={{ background: v.color }} transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                <v.icon className="relative size-4" />
                <span className="relative">{v.label}</span>
                {v.id !== "done" && n > 0 && <span className={cn("relative rounded-full px-1.5 text-xs tabular-nums", on ? "bg-white/25" : "bg-muted")}>{n}</span>}
              </button>
            );
          })}
        </div>
      </LayoutGroup>

      {/* Categories */}
      <div className="no-scrollbar -mx-1 mt-2 flex items-center gap-2 overflow-x-auto px-1 pb-1">
        <CatChip label="All" on={filter === "all"} onClick={() => setFilter("all")} />
        {active.map((c) => (
          <CatChip key={c.id} label={c.name} emoji={c.emoji} color={c.color} on={filter === c.id} onClick={() => setFilter(filter === c.id ? "all" : c.id)} count={open.filter((t) => t.category_id === c.id).length} />
        ))}
        <button type="button" data-variant="ghost" onClick={() => setCatsOpen(true)} className="flex flex-none items-center gap-1 rounded-full border border-dashed px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground">
          <Settings2 className="size-3.5" /> Edit
        </button>
      </div>

      {/* The list */}
      <div className="mt-3">
        {view === "upcoming" ? (
          <Grouped list={list} by={(t) => t.due_date!} label={(d) => dueLabel(d, today)} render={(t) => <Row key={t.id} t={t} cat={catById.get(t.category_id ?? "")} today={today} onToggle={complete} onOpen={setOpenId} onMove={move} />} />
        ) : view === "done" ? (
          <Grouped list={list} by={(t) => (t.done_at ? londonDay(t.done_at) : today)} label={(d) => (d === today ? "Today" : dueLabel(d, today))} render={(t) => <Row key={t.id} t={t} cat={catById.get(t.category_id ?? "")} today={today} onToggle={complete} onOpen={setOpenId} onMove={move} />} />
        ) : (
          <ul className="grid gap-2">
            <AnimatePresence initial={false}>
              {list.map((t) => <Row key={t.id} t={t} cat={catById.get(t.category_id ?? "")} today={today} onToggle={complete} onOpen={setOpenId} onMove={move} />)}
            </AnimatePresence>
          </ul>
        )}
        {list.length === 0 && <Empty view={view} />}
        {view === "today" && doneToday.filter(inFilter).length > 0 && (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-medium text-muted-foreground">Done today ({doneToday.filter(inFilter).length})</summary>
            <ul className="mt-2 grid gap-2">
              {doneToday.filter(inFilter).map((t) => <Row key={t.id} t={t} cat={catById.get(t.category_id ?? "")} today={today} onToggle={complete} onOpen={setOpenId} onMove={move} />)}
            </ul>
          </details>
        )}
        <p className="mt-6 hidden text-center text-xs text-muted-foreground sm:block">Tip: press N to add a task. Swipe a task right to finish it, left to move it to tomorrow.</p>
        <p className="mt-6 text-center text-xs text-muted-foreground sm:hidden">Swipe right to finish · swipe left for tomorrow</p>
      </div>

      <TaskSheet
        task={openTask}
        cats={active}
        goals={goals}
        today={today}
        onClose={() => setOpenId(null)}
        onChange={(id, change) => update(id, change)}
        onDeleted={(id) => setTasks((l) => l.filter((t) => t.id !== id))}
        onToggle={complete}
      />
      <CategorySheet open={catsOpen} cats={cats} onClose={() => setCatsOpen(false)} onSaved={setCats} />
    </div>
  );
}

function CatChip({ label, emoji, color = "var(--foreground)", on, onClick, count }: { label: string; emoji?: string; color?: string; on: boolean; onClick: () => void; count?: number }) {
  return (
    <motion.button
      type="button"
      data-variant="ghost"
      whileTap={{ scale: 0.94 }}
      onClick={onClick}
      className="flex flex-none items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors"
      style={on ? { background: color, borderColor: color, color: "#fff" } : { borderColor: `color-mix(in srgb, ${color} 35%, var(--border))` }}
    >
      {emoji && <span aria-hidden>{emoji}</span>}
      <span className="font-medium">{label}</span>
      {!!count && <span className={cn("rounded-full px-1.5 text-xs tabular-nums", on ? "bg-white/25" : "bg-muted text-muted-foreground")}>{count}</span>}
    </motion.button>
  );
}

function Grouped({ list, by, label, render }: { list: Task[]; by: (t: Task) => string; label: (k: string) => string; render: (t: Task) => React.ReactNode }) {
  const groups = new Map<string, Task[]>();
  for (const t of list) {
    const k = by(t);
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  return (
    <div className="grid gap-5">
      {[...groups.entries()].map(([k, items]) => (
        <section key={k}>
          <h3 className="mb-2 flex items-baseline gap-2 text-sm font-semibold">{label(k)} <span className="text-xs font-normal text-muted-foreground">{items.length}</span></h3>
          <ul className="grid gap-2">
            <AnimatePresence initial={false}>{items.map(render)}</AnimatePresence>
          </ul>
        </section>
      ))}
    </div>
  );
}

function Empty({ view }: { view: View }) {
  const text: Record<View, [string, string]> = {
    today: ["☀️", "Nothing left for today. Add something above, or enjoy the free time."],
    upcoming: ["🗓️", "Nothing planned ahead. Type a task with a date like \"tomorrow\" or \"fri\"."],
    anytime: ["📥", "No undated tasks. Things without a date land here."],
    someday: ["🌙", "Park ideas here: add \"someday\" to a task."],
    done: ["✅", "Finished tasks from the last 30 days show here."],
  };
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-dashed p-8 text-center">
      <p className="text-4xl">{text[view][0]}</p>
      <p className="mt-2 text-sm text-muted-foreground" style={{ whiteSpace: "normal" }}>{text[view][1]}</p>
    </motion.div>
  );
}

function Row({ t, cat, today, onToggle, onOpen, onMove }: { t: Task; cat?: Category; today: string; onToggle: (t: Task, done: boolean) => void; onOpen: (id: string) => void; onMove: (t: Task, due: string | null, someday?: boolean) => void }) {
  const x = useMotionValue(0);
  const right = useTransform(x, [0, 90], [0, 1]);
  const left = useTransform(x, [-90, 0], [1, 0]);
  const done = t.status === "done";
  const overdue = !done && t.due_date && t.due_date < today;
  const colour = cat?.color ?? "#98a2b3";
  const [pop, setPop] = useState(false);

  function tick() {
    if (done) return onToggle(t, false);
    setPop(true);
    setTimeout(() => onToggle(t, true), 380);
  }

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 60, height: 0, marginTop: -8, transition: { duration: 0.25 } }}
      className="relative overflow-hidden rounded-2xl"
    >
      {/* Swipe backgrounds */}
      <motion.div style={{ opacity: right }} className="absolute inset-0 flex items-center bg-[#12b76a] pl-5 text-white"><Check className="size-6" /><span className="ml-2 text-sm font-semibold">Done</span></motion.div>
      <motion.div style={{ opacity: left }} className="absolute inset-0 flex items-center justify-end bg-[#0ba5ec] pr-5 text-white"><span className="mr-2 text-sm font-semibold">Tomorrow</span><Sunrise className="size-6" /></motion.div>

      <motion.div
        drag={done ? false : "x"}
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.7}
        style={{ x, borderLeftColor: colour }}
        onDragEnd={(_, info) => {
          if (info.offset.x > 90) tick();
          else if (info.offset.x < -90) onMove(t, addDays(today, 1));
        }}
        className={cn("relative flex items-center gap-3 border border-l-4 bg-card px-3 py-3 shadow-xs", "rounded-2xl", done && "opacity-60")}
      >
        <button type="button" data-variant="ghost" onClick={tick} aria-label={done ? "Mark not done" : "Mark done"} className="relative flex size-7 flex-none items-center justify-center rounded-full border-2" style={{ borderColor: colour, background: done || pop ? colour : "transparent" }}>
          <AnimatePresence>
            {(done || pop) && (
              <motion.svg viewBox="0 0 24 24" className="size-4 text-white" initial={{ scale: 0.4 }} animate={{ scale: 1 }}>
                <motion.path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: done ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.3 }} />
              </motion.svg>
            )}
          </AnimatePresence>
          {pop && !done && <motion.span className="absolute inset-0 rounded-full" style={{ boxShadow: `0 0 0 0 ${colour}` }} animate={{ boxShadow: `0 0 0 12px transparent` }} transition={{ duration: 0.45 }} />}
        </button>

        <button type="button" data-variant="ghost" onClick={() => onOpen(t.id)} className="min-w-0 flex-1 text-left">
          <span className={cn("block truncate font-medium", done && "line-through")}>{t.title}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
            {t.due_date && (
              <span className={cn("inline-flex items-center gap-1", overdue && "font-semibold text-[#f04438]", t.due_date === today && !done && "font-semibold text-[#f79009]")}>
                <CalendarDays className="size-3" />{dueLabel(t.due_date, today)}
              </span>
            )}
            {t.someday && <span className="inline-flex items-center gap-1"><Moon className="size-3" />Someday</span>}
            {cat && <span className="inline-flex items-center gap-1"><span aria-hidden>{cat.emoji}</span>{cat.name}</span>}
            {t.remind_at && <Bell className="size-3" aria-label="Has a reminder" />}
            {t.notes && <NotebookText className="size-3" aria-label="Has notes" />}
          </span>
        </button>
        {t.priority === 1 && !done && <Flag className="size-4 flex-none fill-[#f04438] text-[#f04438]" aria-label="Important" />}
        <ChevronRight className="size-4 flex-none text-muted-foreground/50" />
      </motion.div>
    </motion.li>
  );
}

function QuickAdd({ inputRef, cats, view, filter, today, onAdd, onSaved }: {
  inputRef: React.RefObject<HTMLInputElement | null>; cats: Category[]; view: View; filter: string; today: string;
  onAdd: (t: Task) => void; onSaved: (tmp: string, id: string) => void;
}) {
  const [text, setText] = useState("");
  const [focus, setFocus] = useState(false);
  const [pickCat, setPickCat] = useState<string | null>(null);
  const [pickWhen, setPickWhen] = useState<"view" | "today" | "tomorrow" | "none" | "someday">("view");
  const [pickFlag, setPickFlag] = useState(false);
  const parsed = useMemo(() => parseQuickAdd(text, cats), [text, cats]);

  const defaultCat = filter !== "all" && filter !== "none" ? filter : null;
  const categoryId = parsed.categoryId ?? pickCat ?? defaultCat;
  const viewDue = view === "today" ? today : view === "upcoming" ? addDays(today, 1) : null;
  const whenDue = pickWhen === "today" ? today : pickWhen === "tomorrow" ? addDays(today, 1) : pickWhen === "view" ? viewDue : null;
  const someday = parsed.someday || pickWhen === "someday" || (pickWhen === "view" && view === "someday" && !parsed.due);
  const due = someday ? null : parsed.due ?? whenDue;
  const priority = parsed.priority !== 2 ? parsed.priority : pickFlag ? 1 : 2;
  const cat = cats.find((c) => c.id === categoryId);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!parsed.title) return;
    const tmp = `tmp-${Date.now()}`;
    onAdd({ id: tmp, title: parsed.title, notes: null, priority, due_date: due, remind_at: null, status: "todo", done_at: null, someday, category_id: categoryId, goal_id: null, created_at: new Date().toISOString() });
    setText("");
    setPickFlag(false);
    navigator.vibrate?.(15);
    const id = await createTask({ title: parsed.title, due, someday, priority, categoryId });
    if (id) onSaved(tmp, id);
    else toast.error("Couldn't save that task. Check your connection.");
  }

  const whenOptions: { id: typeof pickWhen; label: string }[] = [
    { id: "today", label: "☀️ Today" },
    { id: "tomorrow", label: "🌅 Tomorrow" },
    { id: "none", label: "📥 No date" },
    { id: "someday", label: "🌙 Someday" },
  ];

  return (
    <form onSubmit={submit} className={cn("rounded-2xl border bg-card p-2 shadow-sm transition-shadow", focus && "shadow-md ring-2 ring-[#465fff]/30")}>
      <div className="flex items-center gap-2">
        <span className="flex size-9 flex-none items-center justify-center rounded-xl text-white" style={{ background: cat?.color ?? "#465fff" }}>
          {cat ? <span>{cat.emoji}</span> : <Plus className="size-5" />}
        </span>
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => setFocus(true)}
          onBlur={() => setTimeout(() => setFocus(false), 150)}
          placeholder="Add a task… e.g. Call mum tomorrow #family"
          aria-label="New task"
          className="min-w-0 flex-1 !border-0 !bg-transparent !px-1 !shadow-none !ring-0 text-[16px]"
          enterKeyHint="done"
        />
        <motion.button whileTap={{ scale: 0.92 }} data-variant="hero" disabled={!parsed.title} className="flex h-9 flex-none items-center rounded-xl bg-[#465fff] px-4 text-sm font-semibold text-white disabled:opacity-40">Add</motion.button>
      </div>

      <AnimatePresence initial={false}>
        {(focus || text) && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-1.5 px-1 pb-1 pt-2">
              {/* What will be saved */}
              <span className="text-xs text-muted-foreground">When:</span>
              {parsed.dateText || parsed.someday ? (
                <span className="rounded-full bg-[#ee46bc]/15 px-2 py-0.5 text-xs font-semibold text-[#c11574]">{parsed.someday ? "🌙 Someday" : `📅 ${dueLabel(parsed.due!, today)}`}</span>
              ) : (
                whenOptions.map((o) => {
                  const on = (pickWhen === o.id) || (pickWhen === "view" && ((o.id === "today" && view === "today") || (o.id === "tomorrow" && view === "upcoming") || (o.id === "none" && view === "anytime") || (o.id === "someday" && view === "someday")));
                  return (
                    <button key={o.id} type="button" data-variant="ghost" onMouseDown={(e) => e.preventDefault()} onClick={() => setPickWhen(o.id)} className={cn("rounded-full border px-2.5 py-1 text-xs", on ? "border-[#465fff] bg-[#465fff] font-semibold text-white" : "text-muted-foreground")}>{o.label}</button>
                  );
                })
              )}
              <button type="button" data-variant="ghost" onMouseDown={(e) => e.preventDefault()} onClick={() => setPickFlag(!pickFlag)} className={cn("ml-auto flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs", priority === 1 ? "border-[#f04438] bg-[#f04438] font-semibold text-white" : "text-muted-foreground")}>
                <Flag className="size-3" /> Important
              </button>
            </div>
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-1 pb-1 pt-1">
              <span className="flex-none self-center text-xs text-muted-foreground">Category:</span>
              {cats.map((c) => {
                const on = categoryId === c.id;
                return (
                  <button key={c.id} type="button" data-variant="ghost" onMouseDown={(e) => e.preventDefault()} onClick={() => setPickCat(on ? null : c.id)} className="flex flex-none items-center gap-1 rounded-full border px-2.5 py-1 text-xs" style={on ? { background: c.color, borderColor: c.color, color: "#fff", fontWeight: 600 } : undefined}>
                    {c.emoji} {c.name}
                  </button>
                );
              })}
            </div>
            <p className="px-1 pb-1 text-[11px] text-muted-foreground">You can also type it: <b>tomorrow</b>, <b>fri</b>, <b>3 Jan</b>, <b>#family</b>, <b>!1</b> for important, <b>someday</b>.</p>
          </motion.div>
        )}
      </AnimatePresence>
    </form>
  );
}
