// Runtime environment access. Values are read lazily so `next build` can run
// without production secrets present.

export class ConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigurationError";
  }
}

const DEV_AUTH_FALLBACK = "partnerpulse-development-auth-secret-change-me-000000";

export function isProduction() {
  return process.env.NODE_ENV === "production";
}

export function getAppUrl() {
  const url = process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  return url.replace(/\/+$/, "");
}

/**
 * Public base URL used for links embedded in outbound email (unsubscribe).
 * Keep APP_URL local for OAuth/dev while pointing this at a publicly reachable
 * HTTPS deployment so recipients do not receive localhost links.
 */
export function getEmailPublicAppUrl() {
  const url =
    process.env.EMAIL_PUBLIC_APP_URL ||
    process.env.PUBLIC_APP_URL ||
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://localhost:3000";
  return url.replace(/\/+$/, "");
}

export function getAuthSecret() {
  const secret = process.env.AUTH_SECRET;
  if (secret && secret.length >= 32) return secret;
  if (isProduction()) {
    throw new ConfigurationError("AUTH_SECRET must be set to a random string of at least 32 characters.");
  }
  return DEV_AUTH_FALLBACK;
}

export function getUnsubscribeSecret() {
  const secret = process.env.UNSUBSCRIBE_SECRET;
  if (secret && secret.length >= 24) return secret;
  return getAuthSecret();
}

export function getEncryptionKeyInput() {
  const key = process.env.CREDENTIALS_ENCRYPTION_KEY;
  if (!key) {
    throw new ConfigurationError(
      "CREDENTIALS_ENCRYPTION_KEY is not configured. Generate one with `openssl rand -base64 32`.",
    );
  }
  return key;
}

export function getCronSecret() {
  return process.env.CRON_SECRET || "";
}

export function getOpenAiApiKey() {
  return process.env.OPENAI_API_KEY || "";
}

export function getAiProvider(): "openai" | "mock" {
  return (process.env.AI_PROVIDER || "openai").toLowerCase() === "mock" ? "mock" : "openai";
}

export function getOpenAiModel() {
  return process.env.OPENAI_MODEL || "gpt-4.1-mini";
}

export function isWebSearchEnabled() {
  return process.env.OPENAI_ENABLE_WEB_SEARCH === "true";
}

export function getWebSearchToolType() {
  return process.env.OPENAI_WEB_SEARCH_TOOL || "web_search_preview";
}

export function getGmailConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID || "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || "";
  const redirectUri =
    process.env.GOOGLE_OAUTH_REDIRECT_URI || `${getAppUrl()}/api/email-accounts/gmail/callback`;
  return { clientId, clientSecret, redirectUri, configured: Boolean(clientId && clientSecret) };
}

export function getResendWebhookSecret() {
  return process.env.RESEND_WEBHOOK_SECRET || "";
}

export function getSmtpConfig() {
  const host = (process.env.SMTP_HOST || "").trim();
  const portValue = Number((process.env.SMTP_PORT || "465").trim());
  const port = Number.isFinite(portValue) && portValue > 0 ? portValue : 465;
  const user = (process.env.SMTP_USER || "").trim();
  const password = process.env.SMTP_PASSWORD || "";
  const fromEmail = (process.env.SMTP_FROM_EMAIL || user).trim().toLowerCase();
  const fromName = (process.env.SMTP_FROM_NAME || "BracketzLab").trim() || "BracketzLab";
  const secureFlag = (process.env.SMTP_SECURE || "").trim().toLowerCase();
  // Default to implicit TLS for port 465; set SMTP_SECURE=false to use STARTTLS (e.g. port 587).
  const secure = secureFlag ? secureFlag === "true" || secureFlag === "1" || secureFlag === "ssl" : port === 465;
  return {
    host,
    port,
    secure,
    user,
    password,
    fromEmail,
    fromName,
    configured: Boolean(host && user && password && fromEmail),
  };
}

export function isSmtpConfigured() {
  return getSmtpConfig().configured;
}

export function getComplianceFallbackAddress() {
  return (
    process.env.COMPLIANCE_FALLBACK_ADDRESS ||
    "BracketzLab — configure a registered postal address in Settings"
  );
}

export function getDemoMode() {
  return process.env.DEMO_MODE === "true";
}

export function getWorkerId() {
  return process.env.WORKER_ID || `worker-${process.pid}`;
}

export function getWorkerPollIntervalMs() {
  const value = Number(process.env.WORKER_POLL_INTERVAL_MS || 15000);
  return Number.isFinite(value) && value >= 1000 ? value : 15000;
}
