import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Refreshes the login session on every request and sends anyone not signed in
// to /login. Each user only ever sees their own rows (row level security).
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // getClaims checks the sign-in token locally (no round trip to Supabase on every click)
  // and still refreshes an expired session.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims?.sub ? { id: data.claims.sub } : null;

  const path = request.nextUrl.pathname;
  // /api/cron (database scheduler) and /api/inbox (the Gmail script) are not browsers; each checks its own token.
  const isPublic = path.startsWith("/login") || path.startsWith("/forgot") || path.startsWith("/auth") || path.startsWith("/api/cron") || path.startsWith("/api/inbox");
  // Signed in and opening the sign-in page: go straight to Today.
  if (user && (path === "/login" || path === "/forgot")) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }
  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.json|icon.svg|icons/|vendor/).*)"],
};
