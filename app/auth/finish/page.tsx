"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

// Email links land here. Works on any device: the sign-in comes in the link itself.
export default function FinishPage() {
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const url = new URL(window.location.href);
      const hash = new URLSearchParams(url.hash.slice(1));
      const q = url.searchParams;
      const type = hash.get("type") ?? q.get("type");
      const next = q.get("next") === "/reset-password" || type === "recovery" ? "/reset-password" : "/";
      const fail = hash.get("error_description") ?? q.get("error_description");
      if (fail) return setError(fail);

      let err: { message: string } | null = null;
      const access = hash.get("access_token");
      const refresh = hash.get("refresh_token");
      if (access && refresh) {
        ({ error: err } = await supabase.auth.setSession({ access_token: access, refresh_token: refresh }));
      } else if (q.get("token_hash") && type) {
        ({ error: err } = await supabase.auth.verifyOtp({ token_hash: q.get("token_hash")!, type: type as "email" | "recovery" }));
      } else if (q.get("code")) {
        ({ error: err } = await supabase.auth.exchangeCodeForSession(q.get("code")!));
      } else {
        err = { message: "This link is incomplete." };
      }
      if (err) return setError("This link has expired or was already used. Please ask for a new one.");
      window.location.replace(next);
    })();
  }, []);

  return (
    <div className="flex min-h-dvh items-center justify-center px-5">
      <div className="w-full max-w-sm rounded-2xl border bg-card p-6 text-center shadow-sm">
        {error ? (
          <>
            <h1 className="mb-2 text-xl">Link not working</h1>
            <p className="mb-5 text-muted-foreground">{error}</p>
            <a href="/login" className="font-medium">Back to sign in</a>
          </>
        ) : (
          <p className="flex items-center justify-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Signing you in…</p>
        )}
      </div>
    </div>
  );
}
