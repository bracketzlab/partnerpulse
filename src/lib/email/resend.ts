import "server-only";
import type { EmailAccount } from "@prisma/client";
import type { ResendCredentials } from "@/lib/email/accounts";
import { sanitizeHeaderValue } from "@/lib/email/mime";
import { EmailProviderError, type OutboundEmail, type ProviderSendResult } from "@/lib/email/types";
import { logger } from "@/lib/logger";

const RESEND_API_URL = "https://api.resend.com/emails";

function parseRetryAfter(header: string | null): number | undefined {
  if (!header) return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds > 0) return Math.ceil(seconds);
  const date = Date.parse(header);
  if (Number.isFinite(date)) return Math.max(1, Math.ceil((date - Date.now()) / 1000));
  return undefined;
}

/**
 * Sends one email through Resend's HTTP API with an Idempotency-Key so that
 * transient failures can be retried safely without duplicate delivery.
 */
export async function sendViaResend(args: {
  account: EmailAccount;
  credentials: ResendCredentials;
  message: OutboundEmail;
}): Promise<ProviderSendResult> {
  const { account, credentials, message } = args;
  const from = `${sanitizeHeaderValue(account.displayName).replace(/[<>]/g, "")} <${account.email}>`;

  let response: Response;
  try {
    response = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${credentials.apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": message.idempotencyKey,
      },
      body: JSON.stringify({
        from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
        headers: {
          "List-Unsubscribe": `<${message.unsubscribeUrl}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
        tags: [
          { name: "recipient_id", value: message.recipientId },
          { name: "campaign_id", value: message.campaignId },
        ],
      }),
      signal: AbortSignal.timeout(25_000),
      cache: "no-store",
    });
  } catch (error) {
    const isTimeout = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    // Safe to retry: Resend deduplicates requests carrying the same Idempotency-Key.
    throw new EmailProviderError(
      "TRANSIENT",
      isTimeout
        ? "Resend request timed out. It will be retried using the same idempotency key."
        : "Network error while contacting Resend. It will be retried using the same idempotency key.",
      { retryable: true },
    );
  }

  let payload: Record<string, unknown> = {};
  const rawText = await response.text().catch(() => "");
  try {
    payload = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
  } catch {
    payload = {};
  }

  if (response.ok) {
    const id = typeof payload.id === "string" ? payload.id : "";
    if (!id) {
      throw new EmailProviderError(
        "UNKNOWN_OUTCOME",
        "Resend accepted the request but returned no message id. Verify delivery in Resend before retrying.",
        { outcomeUnknown: true },
      );
    }
    return { providerMessageId: id, providerThreadId: null };
  }

  const providerMessage =
    (typeof payload.message === "string" && payload.message) ||
    (typeof (payload.error as { message?: string } | undefined)?.message === "string"
      ? (payload.error as { message: string }).message
      : rawText.slice(0, 300));
  const providerName = typeof payload.name === "string" ? payload.name : "";
  const haystack = `${providerMessage} ${providerName}`.toLowerCase();
  logger.warn("Resend API send failed", {
    status: response.status,
    providerName,
    providerMessage: providerMessage.slice(0, 300),
  });

  if (response.status === 429) {
    throw new EmailProviderError("RATE_LIMIT", "Resend rate limit reached. The email will be retried later.", {
      retryable: true,
      retryAfterSeconds: parseRetryAfter(response.headers.get("retry-after")) ?? 60,
      status: 429,
    });
  }
  if (response.status === 401 || response.status === 403) {
    throw new EmailProviderError(
      "AUTH",
      "Resend rejected the API key or sending domain permissions. Check the API key and verified domain, then reconnect the account.",
      { status: response.status },
    );
  }
  if (response.status === 422 || response.status === 400) {
    if (/(recipient|`to`|"to"|email address).*(invalid|missing|not valid)|invalid.*(recipient|email)/.test(haystack)) {
      throw new EmailProviderError("INVALID_RECIPIENT", `Resend rejected the recipient: ${providerMessage}`, {
        status: response.status,
      });
    }
    throw new EmailProviderError("PERMANENT", `Resend rejected this email: ${providerMessage || "validation error"}.`, {
      status: response.status,
    });
  }
  if (response.status >= 500) {
    throw new EmailProviderError("TRANSIENT", "Resend is temporarily unavailable. The email will be retried safely.", {
      retryable: true,
      retryAfterSeconds: parseRetryAfter(response.headers.get("retry-after")) ?? 60,
      status: response.status,
    });
  }
  throw new EmailProviderError("PERMANENT", `Resend send failed (HTTP ${response.status}): ${providerMessage || "unknown error"}.`, {
    status: response.status,
  });
}
