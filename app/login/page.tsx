"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        shouldCreateUser: true, // a new email creates its own private account
      },
    });
    if (error) {
      setError(error.message);
      setState("error");
    } else {
      setState("sent");
    }
  }

  return (
    <>
      <h1>Sign in or create your account</h1>
      <div className="card">
        {state === "sent" ? (
          <p className="empty">Check your email for the sign-in link. New here? The same link creates your account.</p>
        ) : (
          <form className="row" onSubmit={sendLink}>
            <input
              type="email"
              required
              placeholder="Your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={{ flex: "1 1 220px" }}
            />
            <button disabled={state === "sending"}>
              {state === "sending" ? "Sending…" : "Email me a link"}
            </button>
          </form>
        )}
        {state === "error" && <p className="overdue">{error}</p>}
      </div>
    </>
  );
}
