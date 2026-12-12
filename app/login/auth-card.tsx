"use client";

import Link from "next/link";
import { useState } from "react";
import { Eye, EyeOff, Loader2, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { createEmailClient, finishUrl } from "@/lib/supabase/email-client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Mode = "signin" | "signup" | "link";

export function AuthCard({ initialMode = "signin", initialError = "" }: { initialMode?: Mode; initialError?: string }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [done, setDone] = useState("");

  const redirect = () => finishUrl();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const supabase = createClient();
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        window.location.assign("/");
        return;
      }
      if (mode === "signup") {
        if (password.length < 8) throw new Error("Use at least 8 characters for your password.");
        const { data, error } = await createEmailClient().auth.signUp({ email, password, options: { emailRedirectTo: redirect() } });
        if (error) throw error;
        if (data.session) {
          await supabase.auth.setSession({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
          window.location.assign("/");
          return;
        }
        setDone("Almost there. We've emailed you a link to confirm your address. Open it and you're in.");
      }
      if (mode === "link") {
        const { error } = await createEmailClient().auth.signInWithOtp({ email, options: { emailRedirectTo: redirect(), shouldCreateUser: true } });
        if (error) throw error;
        setDone("Check your email for a sign-in link. It works for new and existing accounts.");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Something went wrong.";
      setError(msg === "Invalid login credentials" ? "Wrong email or password. Try again, or use Forgot password." : msg);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary"><Mail className="size-6" /></span>
        <p className="text-lg font-semibold">Check your inbox</p>
        <p className="text-muted-foreground">{done}</p>
        <button className="link" onClick={() => setDone("")}>Use a different email</button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 rounded-lg bg-muted p-1" role="tablist">
        {(["signin", "signup"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            data-variant="tab"
            onClick={() => { setMode(m); setError(""); }}
            className={cn("h-9 rounded-md text-sm font-medium transition", mode === m ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}
          >
            {m === "signin" ? "Sign in" : "Sign up"}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className="grid gap-1.5 text-sm font-medium">
          Email
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        </label>
        {mode !== "link" && (
          <label className="grid gap-1.5 text-sm font-medium">
            <span className="flex items-center justify-between">
              Password
              {mode === "signin" && <Link href="/forgot" className="text-sm font-medium">Forgot password?</Link>}
            </span>
            <span className="relative">
              <input
                type={show ? "text" : "password"}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                required
                minLength={mode === "signup" ? 8 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}
                className="w-full pr-11"
              />
              <button type="button" data-variant="icon" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground">
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </span>
          </label>
        )}
        {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        <Button type="submit" size="lg" disabled={busy} className="w-full">
          {busy && <Loader2 className="animate-spin" />}
          {mode === "signin" ? "Sign in" : mode === "signup" ? "Create my account" : "Email me a sign-in link"}
        </Button>
      </form>

      <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" /></div>
      {mode === "link" ? (
        <Button variant="outline" onClick={() => setMode("signin")}>Use email and password</Button>
      ) : (
        <Button variant="outline" onClick={() => { setMode("link"); setError(""); }}><Mail /> Email me a sign-in link instead</Button>
      )}
    </div>
  );
}
