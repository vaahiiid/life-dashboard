import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_NEXT = ["/reset-password"];

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const authError = params.get("error_description");
  if (authError) {
    return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(authError)}`, request.url));
  }
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return NextResponse.redirect(new URL("/login?error=This%20link%20has%20expired%20or%20was%20already%20used.%20Please%20try%20again.", request.url));
    }
  }
  // A password reset started on this device leaves a short-lived cookie saying where to go next.
  const wanted = params.get("next") ?? request.cookies.get("ld_next")?.value ?? "/";
  const next = ALLOWED_NEXT.includes(wanted) ? wanted : "/";
  const res = NextResponse.redirect(new URL(next, request.url));
  res.cookies.delete("ld_next");
  return res;
}
