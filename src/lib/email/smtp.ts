import "server-only";
import nodemailer from "nodemailer";
import type { EmailAccount } from "@prisma/client";
import { getSmtpConfig } from "@/lib/env";
import { sanitizeHeaderValue } from "@/lib/email/mime";
import { EmailProviderError, type OutboundEmail, type ProviderSendResult } from "@/lib/email/types";
import { logger } from "@/lib/logger";

function classifySmtpError(error: unknown): EmailProviderError {
  const err = error as {
    code?: string;
    command?: string;
    responseCode?: number;
    response?: string;
    message?: string;
  } | null;
  const code = (err?.code || "").toUpperCase();
  const responseCode = Number(err?.responseCode) || 0;
  const message = (err?.message || String(error)).slice(0, 400);
  const response = (err?.response || "").slice(0, 400);
  const haystack = `${code} ${responseCode} ${response} ${message}`.toLowerCase();

  logger.warn("SMTP send failed", {
    code,
    responseCode,
    command: err?.command,
    message: message.slice(0, 300),
  });

  if (code === "EAUTH" || responseCode === 530 || responseCode === 534 || responseCode === 535) {
    return new EmailProviderError(
      "AUTH",
      "The SMTP server rejected the mailbox username or password. Check SMTP_USER / SMTP_PASSWORD and reconnect the sender account.",
      { status: responseCode || undefined },
    );
  }

  if (code === "EENVELOPE" && responseCode >= 500) {
    if (responseCode === 550 || responseCode === 551 || responseCode === 553 || /(no such user|mailbox|recipient|unknown user)/.test(haystack)) {
      return new EmailProviderError("INVALID_RECIPIENT", `SMTP server rejected the recipient: ${response || message}`, {
        status: responseCode,
      });
    }
    return new EmailProviderError("PERMANENT", `SMTP server rejected this message: ${response || message}`, {
      status: responseCode,
    });
  }

  if (responseCode === 421 || responseCode === 450 || responseCode === 451 || responseCode === 452) {
    return new EmailProviderError("RATE_LIMIT", "SMTP server is rate limiting or temporarily unavailable. The email will be retried later.", {
      retryable: true,
      retryAfterSeconds: 300,
      status: responseCode,
    });
  }

  if (responseCode >= 500) {
    return new EmailProviderError("PERMANENT", `SMTP server rejected this email: ${response || message}`, {
      status: responseCode,
    });
  }

  if (code === "ECONNECTION" || code === "EDNS" || code === "ETIMEDOUT" || code === "ESOCKET") {
    return new EmailProviderError(
      "UNKNOWN_OUTCOME",
      "The SMTP connection timed out or dropped after submission. To avoid a duplicate email, this recipient will not be retried automatically — verify in the Sent mailbox before retrying.",
      { outcomeUnknown: true },
    );
  }

  return new EmailProviderError("UNKNOWN_OUTCOME", `SMTP send failed: ${message}`, { outcomeUnknown: true });
}

/**
 * Sends one email through the configured SMTP mailbox (e.g. Hostinger).
 * The From address always comes from SMTP_FROM_EMAIL so the sender identity
 * matches the authenticated mailbox.
 */
export async function sendViaSmtp(args: {
  account: EmailAccount;
  message: OutboundEmail;
}): Promise<ProviderSendResult> {
  const { account, message } = args;
  const config = getSmtpConfig();
  if (!config.configured) {
    throw new EmailProviderError(
      "AUTH",
      "SMTP is not fully configured on this server. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD and SMTP_FROM_EMAIL.",
      {},
    );
  }

  const fromName = sanitizeHeaderValue(config.fromName || account.displayName || config.fromEmail).replace(/["\\]/g, "");
  const fromEmail = sanitizeHeaderValue(config.fromEmail);

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    requireTLS: !config.secure,
    auth: { user: config.user, pass: config.password },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 25_000,
    tls: { servername: config.host, minVersion: "TLSv1.2" },
  });

  try {
    const info = await transporter.sendMail({
      from: { name: fromName, address: fromEmail },
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
      headers: {
        "List-Unsubscribe": `<${sanitizeHeaderValue(message.unsubscribeUrl)}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        "Auto-Submitted": "auto-generated",
      },
    });
    const messageId = typeof info.messageId === "string" && info.messageId ? info.messageId : `${message.idempotencyKey}@smtp`;
    return { providerMessageId: messageId, providerThreadId: null };
  } catch (error) {
    throw classifySmtpError(error);
  } finally {
    transporter.close();
  }
}
