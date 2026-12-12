import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

// Email links (sign-up confirm, sign-in link, password reset) land here.
// Uses the token in the link itself, so it works on any device or browser,
// not only the one where the email was requested.
const ALLOWED_NEXT = ["/", "/reset-password"];
const TYPES: EmailOtpType[] = ["email", "signup", "magiclink", "recovery", "invite", "email_change"];

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  const wanted = params.get("next") ?? (type === "recovery" ? "/reset-password" : "/");
  const next = ALLOWED_NEXT.includes(wanted) ? wanted : "/";

  if (tokenHash && type && TYPES.includes(type)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) {
      const res = NextResponse.redirect(new URL(next, request.url));
      res.cookies.delete("ld_next");
      return res;
    }
  }
  return NextResponse.redirect(
    new URL("/login?error=This%20link%20has%20expired%20or%20was%20already%20used.%20Please%20ask%20for%20a%20new%20one.", request.url),
  );
}
