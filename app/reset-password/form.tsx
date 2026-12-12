"use client";

import { useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

/** Sets a new password for the signed-in user. Used after a reset email and in Settings. */
export function NewPasswordForm({ after = "/" }: { after?: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 8) return setError("Use at least 8 characters.");
    if (password !== confirm) return setError("The two passwords don't match.");
    setBusy(true);
    const { error } = await createClient().auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(error.message);
    setOk(true);
    setPassword("");
    setConfirm("");
    if (after) setTimeout(() => window.location.assign(after), 1200);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <label className="grid gap-1.5 text-sm font-medium">
        New password
        <input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Type it again
        <input type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </label>
      {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
      {ok && <p className="flex items-center gap-2 text-sm" style={{ color: "var(--c-health)" }}><CheckCircle2 className="size-4" /> Password saved.</p>}
      <Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Save new password</Button>
    </form>
  );
}
