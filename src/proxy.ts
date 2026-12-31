import { NextRequest, NextResponse } from "next/server";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth-session";

const PUBLIC_PATHS = new Set([
  "/login",
  "/api/auth/login",
  "/api/auth/session",
  "/api/auth/logout",
  "/api/health",
  "/api/broker-config/fyers/callback",
]);

function isInternalRequest(request: NextRequest): boolean {
  const expected = process.env.OCP_INTERNAL_TOKEN;
  const supplied = request.headers.get("x-ocp-internal-token") || "";
  if (!expected || expected.length < 32 || supplied.length !== expected.length) return false;
  // Compare all bytes for equal-length secrets instead of returning on the first mismatch.
  const encoder = new TextEncoder();
  const a = encoder.encode(supplied);
  const b = encoder.encode(expected);
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a[i] ^ b[i];
  return mismatch === 0;
}

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Packaged Electron binds the Next.js server to 127.0.0.1; desktop users
  // authenticate with their Windows account, not the cloud login middleware.
  if (process.env.OCP_DESKTOP_MODE === "true") return NextResponse.next();

  if (
    PUBLIC_PATHS.has(pathname)
    || pathname.startsWith("/_next/")
    || pathname === "/logo.svg"
    || pathname === "/favicon.ico"
    || pathname === "/manifest.webmanifest"
  ) {
    return NextResponse.next();
  }

  if (isInternalRequest(request)) return NextResponse.next();

  const authConfigured = Boolean(
    process.env.OCP_ACCESS_PASSWORD
    && process.env.OCP_ACCESS_PASSWORD.length >= 12
    && process.env.OCP_AUTH_SECRET
    && process.env.OCP_AUTH_SECRET.length >= 32,
  );

  // Fail closed in production: a missing secret must never expose the trading dashboard.
  if (!authConfigured && process.env.NODE_ENV === "production") {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Cloud authentication is not configured." }, { status: 503 });
    }
    return new NextResponse("Cloud authentication is not configured. Set OCP_ACCESS_PASSWORD and OCP_AUTH_SECRET.", { status: 503 });
  }

  if (!authConfigured) return NextResponse.next();

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (verifySessionToken(token, process.env.OCP_AUTH_SECRET)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const loginUrl = new URL("/login", request.url);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|logo.svg).*)"],
};
