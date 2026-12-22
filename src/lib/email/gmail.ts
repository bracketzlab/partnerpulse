import "server-only";
import type { EmailAccount } from "@prisma/client";
import { getGmailConfig } from "@/lib/env";
import { AppError, badRequest, serviceUnavailable } from "@/lib/errors";
import { encryptAccountCredentials, type GmailCredentials } from "@/lib/email/accounts";
import { buildGmailRawMessage } from "@/lib/email/mime";
import { EmailProviderError, type OutboundEmail, type ProviderSendResult } from "@/lib/email/types";
import { logger } from "@/lib/logger";

export const GMAIL_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/gmail.readonly",
];

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GMAIL_SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";

export function isGmailConfigured(): boolean {
  return getGmailConfig().configured;
}

export function buildGmailAuthUrl(state: string): string {
  const config = getGmailConfig();
  if (!config.configured) {
    throw badRequest(
      "Gmail OAuth is not configured on this server. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or connect Resend instead.",
    );
  }
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    scope: GMAIL_SCOPES.join(" "),
    access_type: "offline",
    include_granted_scopes: "true",
    prompt: "consent",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export interface GoogleTokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
  token_type?: string;
  id_token?: string;
}

async function requestGoogleToken(body: Record<string, string>): Promise<GoogleTokenResponse> {
  let response: Response;
  try {
    response = await fetch(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(body).toString(),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  } catch {
    throw new AppError(502, "GOOGLE_UNREACHABLE", "We could not reach Google to authorise the Gmail account. Please try again.");
  }
  let payload: Record<string, unknown> = {};
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    // ignore
  }
  if (!response.ok) {
    const code = typeof payload.error === "string" ? payload.error : `http_${response.status}`;
    if (body.grant_type === "refresh_token") {
      if (code === "invalid_grant") {
        throw new EmailProviderError("AUTH", "Gmail authorisation has expired or was revoked. Reconnect the account.", { status: response.status });
      }
      throw new EmailProviderError("TRANSIENT", `Google token refresh failed (${code}).`, {
        retryable: response.status >= 500 || response.status === 429,
        status: response.status,
      });
    }
    const description = typeof payload.error_description === "string" ? `: ${payload.error_description}` : "";
    throw badRequest(`Google rejected the authorisation request (${code}${description}). Please try connecting again.`);
  }
  return payload as unknown as GoogleTokenResponse;
}

export function gmailCredentialsFromToken(
  token: GoogleTokenResponse,
  email: string,
): GmailCredentials {
  return {
    accessToken: token.access_token,
    refreshToken: token.refresh_token || "",
    tokenExpiry: new Date(Date.now() + Math.max(60, token.expires_in || 3600) * 1000).toISOString(),
    scope: token.scope,
    tokenType: token.token_type,
    email,
  };
}

export async function exchangeGmailCode(code: string): Promise<{ credentials: GmailCredentials; email: string; name: string | null }> {
  const config = getGmailConfig();
  if (!config.configured) throw badRequest("Gmail OAuth is not configured on this server.");
  const token = await requestGoogleToken({
    code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: config.redirectUri,
    grant_type: "authorization_code",
  });
  if (!token.access_token) throw badRequest("Google did not return an access token. Please try again.");

  let email = "";
  let name: string | null = null;
  try {
    const response = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${token.access_token}` },
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (response.ok) {
      const profile = (await response.json()) as { email?: string; name?: string };
      email = profile.email || "";
      name = profile.name || null;
    }
  } catch {
    // handled below
  }
  if (!email) throw badRequest("We could not read the Gmail address from the Google account. Please retry the connection.");

  return { credentials: gmailCredentialsFromToken(token, email), email: email.toLowerCase(), name };
}

export async function refreshGmailAccessToken(refreshToken: string): Promise<GoogleTokenResponse> {
  if (!refreshToken) {
    throw new EmailProviderError("AUTH", "Gmail refresh token is missing. Reconnect the account.", {});
  }
  const config = getGmailConfig();
  if (!config.configured) {
    throw new EmailProviderError("AUTH", "Gmail OAuth is not configured on the server.", {});
  }
  return requestGoogleToken({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });
}

export async function getFreshGmailCredentials(credentials: GmailCredentials): Promise<{
  credentials: GmailCredentials;
  updated: boolean;
}> {
  const expiry = new Date(credentials.tokenExpiry).getTime();
  if (credentials.accessToken && Number.isFinite(expiry) && expiry - Date.now() > 90_000) {
    return { credentials, updated: false };
  }
  const token = await refreshGmailAccessToken(credentials.refreshToken);
  const next: GmailCredentials = {
    ...credentials,
    accessToken: token.access_token,
    tokenExpiry: new Date(Date.now() + Math.max(60, token.expires_in || 3600) * 1000).toISOString(),
    ...(token.refresh_token ? { refreshToken: token.refresh_token } : {}),
    scope: token.scope || credentials.scope,
    tokenType: token.token_type || credentials.tokenType,
  };
  return { credentials: next, updated: true };
}

const ensureFreshCredentials = getFreshGmailCredentials;

function parseRetryAfter(header: string | null): number | undefined {
  if (!header) return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds > 0) return Math.ceil(seconds);
  const date = Date.parse(header);
  if (Number.isFinite(date)) return Math.max(1, Math.ceil((date - Date.now()) / 1000));
  return undefined;
}

function classifyGmailError(status: number, bodyText: string, retryAfterHeader: string | null): EmailProviderError {
  let message = "";
  let reason = "";
  try {
    const parsed = JSON.parse(bodyText) as { error?: { message?: string; status?: string; errors?: Array<{ reason?: string }>; details?: Array<{ reason?: string }> } };
    message = parsed.error?.message || "";
    reason = parsed.error?.errors?.[0]?.reason || parsed.error?.details?.[0]?.reason || parsed.error?.status || "";
  } catch {
    message = bodyText.slice(0, 300);
  }
  const haystack = `${message} ${reason}`.toLowerCase();
  logger.warn("Gmail API send failed", { status, reason, message: message.slice(0, 300) });

  if (status === 429 || (status === 403 && /(rate|quota|limit|daily)/.test(haystack))) {
    return new EmailProviderError("RATE_LIMIT", "Gmail sending limit reached. PartnerPulse will retry later.", {
      retryable: true,
      retryAfterSeconds: parseRetryAfter(retryAfterHeader) ?? 300,
      status,
    });
  }
  if (status === 401 || status === 403) {
    return new EmailProviderError("AUTH", "Gmail authorisation failed. Reconnect the sender account in Email Accounts.", { status });
  }
  if (status === 400) {
    if (/(invalid.*(to|recipient|email)|recipient.*invalid)/.test(haystack)) {
      return new EmailProviderError("INVALID_RECIPIENT", "Gmail rejected the recipient address as invalid.", { status });
    }
    return new EmailProviderError("PERMANENT", `Gmail rejected this message: ${message || "invalid request"}.`, { status });
  }
  if (status >= 500) {
    return new EmailProviderError(
      "UNKNOWN_OUTCOME",
      "Gmail returned a server error after the message was submitted. To avoid a duplicate email, this recipient will not be retried automatically — verify in Gmail before retrying.",
      { outcomeUnknown: true, status },
    );
  }
  return new EmailProviderError("PERMANENT", `Gmail send failed (HTTP ${status}): ${message || "unknown error"}.`, { status });
}

async function sendGmailRequest(
  accessToken: string,
  raw: string,
): Promise<{ ok: true; id: string; threadId: string | null } | { ok: false; status: number; bodyText: string; retryAfter: string | null }> {
  try {
    const response = await fetch(GMAIL_SEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw }),
      signal: AbortSignal.timeout(25_000),
      cache: "no-store",
    });
    if (!response.ok) {
      return { ok: false, status: response.status, bodyText: await response.text().catch(() => ""), retryAfter: response.headers.get("retry-after") };
    }
    const payload = (await response.json()) as { id?: string; threadId?: string };
    if (!payload.id) {
      return { ok: false, status: 502, bodyText: "Gmail returned an unexpected response without a message id.", retryAfter: null };
    }
    return { ok: true, id: payload.id, threadId: payload.threadId ?? null };
  } catch (error) {
    const isTimeout = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return {
      ok: false,
      status: isTimeout ? 504 : 0,
      bodyText: isTimeout ? "Gmail send request timed out." : "Network error while sending through Gmail.",
      retryAfter: null,
    };
  }
}

/**
 * Sends one plain-text email through the Gmail API. Retries only where it is
 * safe: token refresh and explicit rate-limit responses. Unknown outcomes are
 * never retried automatically, preventing duplicate emails.
 */
export async function sendViaGmail(args: {
  account: EmailAccount;
  credentials: GmailCredentials;
  message: OutboundEmail;
}): Promise<ProviderSendResult> {
  const { account, message } = args;
  let { credentials, updated } = await ensureFreshCredentials(args.credentials);
  let refreshedAfter401 = false;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const raw = buildGmailRawMessage({
      fromName: account.displayName,
      fromEmail: account.email,
      to: message.to,
      subject: message.subject,
      text: message.text,
      unsubscribeUrl: message.unsubscribeUrl,
    });
    const result = await sendGmailRequest(credentials.accessToken, raw);
    if (result.ok) {
      return {
        providerMessageId: result.id,
        providerThreadId: result.threadId,
        updatedCredentialsEncrypted: updated ? encryptAccountCredentials(credentials) : undefined,
      };
    }

    if (result.status === 401 && !refreshedAfter401) {
      // Access token may have been revoked early — refresh once and retry.
      try {
        const token = await refreshGmailAccessToken(credentials.refreshToken);
        credentials = {
          ...credentials,
          accessToken: token.access_token,
          tokenExpiry: new Date(Date.now() + Math.max(60, token.expires_in || 3600) * 1000).toISOString(),
          ...(token.refresh_token ? { refreshToken: token.refresh_token } : {}),
        };
        updated = true;
        refreshedAfter401 = true;
        continue;
      } catch (error) {
        if (error instanceof EmailProviderError) throw error;
        throw new EmailProviderError("AUTH", "Gmail authorisation failed. Reconnect the sender account.", {});
      }
    }

    if (result.status === 0 || result.status === 504) {
      throw new EmailProviderError(
        "UNKNOWN_OUTCOME",
        "The Gmail request timed out or lost connection after submission. To avoid a duplicate email, this recipient will not be retried automatically — verify in Gmail before retrying.",
        { outcomeUnknown: true },
      );
    }
    throw classifyGmailError(result.status, result.bodyText, result.retryAfter);
  }

  throw new EmailProviderError("AUTH", "Gmail authorisation failed after refreshing the token. Reconnect the sender account.");
}
