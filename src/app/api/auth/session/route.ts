import { NextRequest, NextResponse } from "next/server";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth-session";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const authenticated = verifySessionToken(
    request.cookies.get(SESSION_COOKIE_NAME)?.value,
    process.env.OCP_AUTH_SECRET,
  );
  return NextResponse.json({ authenticated }, { headers: { "Cache-Control": "no-store" } });
}
