"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, KeyRound, Loader2, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

export default function ForgotPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    // Remember (on this device, for 1 hour) to open the "new password" page after the email link.
    document.cookie = "ld_next=/reset-password; path=/; max-age=3600; samesite=lax; secure";
    const { error } = await createClient().auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth/callback` });
    setBusy(false);
    if (error) setError(error.message);
    else setSent(true);
  }

  return (
    <div className="flex min-h-dvh items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm rounded-2xl border bg-card p-6 shadow-sm">
        <span className="mb-4 flex size-11 items-center justify-center rounded-full bg-secondary text-primary"><KeyRound className="size-5" /></span>
        {sent ? (
          <>
            <h1 className="mb-2 text-xl">Check your email</h1>
            <p className="mb-6 text-muted-foreground">If an account exists for {email}, we&apos;ve sent a link to set a new password. It works once and expires after an hour.</p>
          </>
        ) : (
          <>
            <h1 className="mb-1 text-xl">Forgot your password?</h1>
            <p className="mb-5 text-muted-foreground">Enter your email and we&apos;ll send you a link to set a new one.</p>
            <form onSubmit={submit} className="flex flex-col gap-4">
              <label className="grid gap-1.5 text-sm font-medium">
                Email
                <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              </label>
              {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
              <Button type="submit" size="lg" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Mail />} Send reset link</Button>
            </form>
          </>
        )}
        <Link href="/login" className="mt-5 inline-flex items-center gap-1 text-sm font-medium"><ArrowLeft className="size-4" /> Back to sign in</Link>
      </div>
    </div>
  );
}
