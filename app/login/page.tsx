import { CalendarClock, CheckSquare, Flame, Sparkles } from "lucide-react";
import { AuthCard } from "./auth-card";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ mode?: string; error?: string }> }) {
  const { mode, error } = await searchParams;
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <section className="hidden flex-col justify-between p-10 text-white lg:flex" style={{ background: "linear-gradient(135deg, #465fff 0%, #7a5af8 55%, #ee46bc 100%)" }}>
        <div className="flex items-center gap-2 text-lg font-semibold"><span className="flex size-9 items-center justify-center rounded-lg bg-white/20"><CheckSquare className="size-5" /></span> Life</div>
        <div className="max-w-md">
          <h1 className="mb-4 text-4xl font-bold leading-tight tracking-tight">Your whole life, one clear dashboard.</h1>
          <ul className="flex flex-col gap-3 text-white/90">
            <li className="flex gap-3"><Flame className="mt-0.5 size-5 flex-none" /> Stay motivated with streaks and a daily score.</li>
            <li className="flex gap-3"><Sparkles className="mt-0.5 size-5 flex-none" /> See how you are doing across work, health, money and learning.</li>
            <li className="flex gap-3"><CalendarClock className="mt-0.5 size-5 flex-none" /> Get ahead: next meetings, reminders and a 5am plan by email.</li>
          </ul>
        </div>
        <p className="text-sm text-white/70">Private by design: only you can see your data.</p>
      </section>

      <section className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2 text-lg font-semibold lg:hidden"><span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground"><CheckSquare className="size-5" /></span> Life</div>
          <h2 className="mb-1 text-2xl font-semibold text-foreground">Welcome</h2>
          <p className="mb-6 text-muted-foreground">Sign in, or create a free account in seconds.</p>
          <AuthCard initialMode={mode === "signup" ? "signup" : "signin"} initialError={error ?? ""} />
        </div>
      </section>
    </div>
  );
}
