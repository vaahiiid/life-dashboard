import { NextResponse, type NextRequest } from "next/server";
import { searchUsda, usdaById } from "@/lib/usda";

// Built-in generic foods (USDA). Instant, no outside service needed.
export async function GET(request: NextRequest) {
  const id = Number(request.nextUrl.searchParams.get("id"));
  if (id > 0) return NextResponse.json({ results: [usdaById(id)].filter(Boolean) });
  const q = request.nextUrl.searchParams.get("q")?.trim().slice(0, 80) ?? "";
  return NextResponse.json({ results: q.length >= 2 ? searchUsda(q) : [] }, { headers: { "Cache-Control": "private, max-age=3600" } });
}
