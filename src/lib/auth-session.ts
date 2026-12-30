import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE_NAME = "ocp_session";
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createSessionToken(secret: string, now = Date.now()): string {
  const issuedAt = Math.floor(now / 1000);
  const payload = Buffer.from(JSON.stringify({
    iat: issuedAt,
    exp: issuedAt + SESSION_TTL_SECONDS,
  })).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

export function verifySessionToken(token: string | undefined, secret: string | undefined, now = Date.now()): boolean {
  if (!token || !secret || secret.length < 32) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;

  const [payload, signature] = parts;
  if (!safeEqual(signature, sign(payload, secret))) return false;

  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { iat?: number; exp?: number };
    const nowSeconds = Math.floor(now / 1000);
    return Number.isFinite(data.iat) && Number.isFinite(data.exp)
      && (data.iat as number) <= nowSeconds + 60
      && (data.exp as number) > nowSeconds
      && (data.exp as number) - (data.iat as number) <= SESSION_TTL_SECONDS;
  } catch {
    return false;
  }
}

export function constantTimeTextEqual(candidate: string, expected: string): boolean {
  const left = createHmac("sha256", "ocp-password-compare").update(candidate).digest();
  const right = createHmac("sha256", "ocp-password-compare").update(expected).digest();
  return timingSafeEqual(left, right);
}
