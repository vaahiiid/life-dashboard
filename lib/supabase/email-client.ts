import { createClient } from "@supabase/supabase-js";

// Used only to ASK for an email (sign-up confirm, sign-in link, password reset).
// "implicit" flow means the link in the email works on any phone or computer,
// not only in the browser where it was requested.
export function createEmailClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export function finishUrl(next: "/" | "/reset-password" = "/") {
  return `${window.location.origin}/auth/finish${next === "/" ? "" : "?next=" + encodeURIComponent(next)}`;
}
