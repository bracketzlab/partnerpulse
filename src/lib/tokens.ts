import { hmacSha256, safeEqual } from "@/lib/crypto";
import { getAuthSecret, getUnsubscribeSecret } from "@/lib/env";

// ── Unsubscribe tokens (HMAC-signed recipient id) ───────────────────────────

export function signUnsubscribeToken(recipientId: string): string {
  const signature = hmacSha256(`unsubscribe:${recipientId}`, getUnsubscribeSecret());
  return `${recipientId}.${signature}`;
}

export function verifyUnsubscribeToken(token: string): string | null {
  if (!token || token.length > 300) return null;
  const index = token.lastIndexOf(".");
  if (index <= 0) return null;
  const recipientId = token.slice(0, index);
  const signature = token.slice(index + 1);
  const expected = hmacSha256(`unsubscribe:${recipientId}`, getUnsubscribeSecret());
  return safeEqual(signature, expected) ? recipientId : null;
}

// ── OAuth state ─────────────────────────────────────────────────────────────

export interface OAuthStatePayload {
  userId: string;
  organizationId: string;
  nonce: string;
  exp: number;
}

export function signOAuthState(payload: OAuthStatePayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = hmacSha256(`oauth-state:${encoded}`, getAuthSecret());
  return `${encoded}.${signature}`;
}

export function verifyOAuthState(state: string): OAuthStatePayload | null {
  if (!state || state.length > 2000) return null;
  const index = state.lastIndexOf(".");
  if (index <= 0) return null;
  const encoded = state.slice(0, index);
  const signature = state.slice(index + 1);
  const expected = hmacSha256(`oauth-state:${encoded}`, getAuthSecret());
  if (!safeEqual(signature, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as OAuthStatePayload;
    if (!payload.userId || !payload.organizationId || !payload.nonce || !payload.exp) return null;
    if (Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}
