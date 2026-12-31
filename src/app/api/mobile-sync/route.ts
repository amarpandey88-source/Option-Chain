import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SyncKind = "signal" | "journal";
const ALLOWED_KINDS = new Set<SyncKind>(["signal", "journal"]);
const MAX_ITEMS = 100;
const MAX_BODY_BYTES = 512 * 1024;

function constantTimeEqual(candidate: string, expected: string): boolean {
  if (!candidate || !expected) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function authorized(req: NextRequest, mode: "read" | "write"): boolean {
  const expected = mode === "write"
    ? process.env.OCP_MOBILE_SYNC_WRITE_SECRET
    : process.env.OCP_MOBILE_SYNC_READ_SECRET;
  return constantTimeEqual(req.headers.get("x-ocp-sync-key") || "", expected || "");
}

function supabaseConfig() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Mobile sync storage is not configured.");
  return { url, key };
}

function containsCredentialMaterial(value: unknown, depth = 0): boolean {
  if (depth > 12 || value == null) return false;
  if (Array.isArray(value)) return value.some(item => containsCredentialMaterial(item, depth + 1));
  if (typeof value !== "object") return false;
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (/(^|_)(access|refresh)?_?(token|secret|password|api_?key|client_?secret)($|_)/i.test(key)) return true;
    if (containsCredentialMaterial(child, depth + 1)) return true;
  }
  return false;
}

async function storageFetch(path: string, init: RequestInit = {}) {
  const { url, key } = supabaseConfig();
  const response = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    console.error("[mobile-sync] storage error", response.status, detail);
    throw new Error("Mobile sync storage request failed.");
  }
  return response;
}

/** Windows PC publishes safe signal/journal snapshots. No broker credentials are accepted. */
export async function POST(req: NextRequest) {
  if (!authorized(req, "write")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const rawBody = await req.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    const body = JSON.parse(rawBody);
    if (!body || !Array.isArray(body.items) || body.items.length < 1 || body.items.length > MAX_ITEMS) {
      return NextResponse.json({ error: `items must contain 1-${MAX_ITEMS} records` }, { status: 400 });
    }
    const rows: { id: string; kind: SyncKind; payload: unknown; updated_at: string }[] = [];
    for (const item of body.items) {
      if (!item || typeof item.id !== "string" || item.id.length < 1 || item.id.length > 160
        || !ALLOWED_KINDS.has(item.kind) || !item.payload || typeof item.payload !== "object"
        || containsCredentialMaterial(item.payload)) {
        return NextResponse.json({ error: "Invalid record or credential-like field detected." }, { status: 400 });
      }
      rows.push({ id: item.id, kind: item.kind, payload: item.payload, updated_at: new Date().toISOString() });
    }
    const response = await storageFetch("ocp_mobile_sync?on_conflict=kind%2Cid", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(rows),
    });
    return NextResponse.json({ ok: true, synced: rows.length }, { status: response.status === 204 ? 200 : response.status });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sync failed.";
    const status = message.includes("not configured") ? 503 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

/** Android is read-only: it can fetch published signals and journal rows, never write. */
export async function GET(req: NextRequest) {
  if (!authorized(req, "read")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const kind = req.nextUrl.searchParams.get("kind") || "signal";
  if (!ALLOWED_KINDS.has(kind as SyncKind)) return NextResponse.json({ error: "kind must be signal or journal" }, { status: 400 });
  const limit = Math.min(200, Math.max(1, Number(req.nextUrl.searchParams.get("limit") || 100) || 100));
  try {
    const query = `ocp_mobile_sync?select=id,kind,payload,updated_at&kind=eq.${encodeURIComponent(kind)}&order=updated_at.desc&limit=${limit}`;
    const response = await storageFetch(query, { method: "GET" });
    const items = await response.json();
    return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sync read failed.";
    return NextResponse.json({ error: message }, { status: message.includes("not configured") ? 503 : 502 });
  }
}
