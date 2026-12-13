"use client";

import Link, { useLinkStatus } from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  BarChart3, BookOpen, CalendarDays, Briefcase, CheckSquare, Inbox, Landmark, Dumbbell, Cake, Flame, GlassWater, Home, Utensils, LogOut, Settings, ShoppingCart, Target, Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "Today", icon: Home, color: "var(--c-work)" },
  { href: "/calendar", label: "Calendar", icon: CalendarDays, color: "#465fff" },
  { href: "/tasks", label: "Tasks", icon: CheckSquare, color: "var(--c-work)" },
  { href: "/insights", label: "Insights", icon: BarChart3, color: "#7a5af8" },
  { href: "/inbox", label: "Inbox", icon: Inbox, color: "#465fff" },
  { href: "/jobs", label: "Jobs", icon: Briefcase, color: "var(--c-jobs)" },
  { href: "/workouts", label: "Gym", icon: Dumbbell, color: "var(--c-health)" },
  { href: "/food", label: "Calories", icon: Utensils, color: "#12b76a" },
  { href: "/drinks", label: "Drinks", icon: GlassWater, color: "#0ba5ec" },
  { href: "/habits", label: "Habits", icon: Flame, color: "var(--c-habits)" },
  { href: "/money", label: "Money", icon: Wallet, color: "var(--c-money)" },
  { href: "/bank", label: "Bank", icon: Landmark, color: "var(--c-money)" },
  { href: "/shopping", label: "Shopping", icon: ShoppingCart, color: "var(--c-shopping)" },
  { href: "/events", label: "Birthdays", icon: Cake, color: "#ee46bc" },
  { href: "/goals", label: "Goals", icon: Target, color: "var(--c-personal)" },
  { href: "/learning", label: "Learning", icon: BookOpen, color: "var(--c-learning)" },
  { href: "/settings", label: "Settings", icon: Settings, color: "var(--muted-foreground)" },
];
const PHONE = ["/", "/tasks", "/food", "/drinks", "/habits", "/workouts"];

function active(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
}

/** Shows a thin colourful bar at the top while the page you tapped is loading. */
function Pending() {
  const { pending } = useLinkStatus();
  return pending ? <span className="nav-progress" aria-hidden /> : null;
}

export function Shell({ children }: { children: React.ReactNode }) {
  const realPath = usePathname();
  // Highlight the tapped menu item straight away, before the new page arrives.
  const [tapped, setTapped] = useState<string | null>(null);
  useEffect(() => setTapped(null), [realPath]);
  const path = tapped ?? realPath;
  if (path.startsWith("/login") || path.startsWith("/auth") || path.startsWith("/forgot")) {
    return <main>{children}</main>;
  }
  return (
    <div className="min-h-dvh md:flex">
      <aside className="hidden md:flex md:w-60 md:flex-none md:flex-col md:border-r md:bg-sidebar md:px-3 md:py-5 sticky top-0 h-dvh">
        <Link href="/" className="mb-6 flex items-center gap-2 px-3 text-foreground no-underline">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <CheckSquare className="size-4" />
          </span>
          <span className="text-lg font-semibold">Life</span>
        </Link>
        <p className="mb-2 px-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">Menu</p>
        <nav className="flex flex-1 flex-col gap-0.5">
          {LINKS.map(({ href, label, icon: Icon, color }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setTapped(href)}
              className={cn(
                "nav-item flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium no-underline transition",
                active(path, href) ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="size-[18px]" style={{ color: active(path, href) ? undefined : color }} />
              {label}
              <Pending />
            </Link>
          ))}
        </nav>
        <form action="/auth/signout" method="post">
          <button data-variant="ghost" className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-muted">
            <LogOut className="size-[18px]" /> Sign out
          </button>
        </form>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b bg-card/90 px-4 py-3 backdrop-blur md:hidden" style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}>
          <Link href="/" className="flex items-center gap-2 text-foreground no-underline">
            <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground"><CheckSquare className="size-4" /></span>
            <span className="hidden font-semibold min-[420px]:inline">Life</span>
          </Link>
          <div className="no-scrollbar flex min-w-0 items-center gap-0.5 overflow-x-auto">
            {/* Bank is reached from Money on a phone, to keep this row short. */}
            {LINKS.filter((l) => !PHONE.includes(l.href) && l.href !== "/jobs" && l.href !== "/bank").map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} onClick={() => setTapped(href)} aria-label={label} className={cn("nav-item flex size-10 shrink-0 items-center justify-center rounded-lg", active(path, href) ? "bg-secondary text-secondary-foreground" : "text-muted-foreground")}>
                <Icon className="size-5" />
                <Pending />
              </Link>
            ))}
            <Link href="/jobs" onClick={() => setTapped("/jobs")} aria-label="Jobs" className={cn("nav-item flex size-10 shrink-0 items-center justify-center rounded-lg", active(path, "/jobs") ? "bg-secondary text-secondary-foreground" : "text-muted-foreground")}>
              <Briefcase className="size-5" />
              <Pending />
            </Link>
          </div>
        </header>

        <main
          data-section={path === "/" ? "today" : "page"}
          className="mx-auto w-full max-w-6xl px-4 pb-28 pt-5 md:px-8 md:pb-10 md:pt-8"
          style={{ ["--area" as string]: (LINKS.find((l) => l.href !== "/" && active(path, l.href))?.color ?? "var(--primary)") }}
        >
          {children}
        </main>

        <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t bg-card/95 backdrop-blur md:hidden" style={{ paddingBottom: "max(8px, env(safe-area-inset-bottom))" }}>
          {LINKS.filter((l) => PHONE.includes(l.href)).map(({ href, label, icon: Icon, color }) => {
            const on = active(path, href);
            return (
              <Link key={href} href={href} onClick={() => setTapped(href)} className="nav-item flex flex-1 flex-col items-center gap-0.5 pt-2 text-[11px] font-medium no-underline" style={{ color: on ? color : "var(--muted-foreground)" }}>
                <span className={cn("flex h-7 w-12 items-center justify-center rounded-full transition-all duration-300", on ? "scale-110 bg-secondary" : "scale-100")}>
                  <Icon className="size-5" />
                </span>
                {label}
                <Pending />
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
