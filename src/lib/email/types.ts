export type ProviderErrorKind =
  | "AUTH"
  | "RATE_LIMIT"
  | "INVALID_RECIPIENT"
  | "TRANSIENT"
  | "PERMANENT"
  | "UNKNOWN_OUTCOME";

export class EmailProviderError extends Error {
  kind: ProviderErrorKind;
  retryable: boolean;
  outcomeUnknown: boolean;
  retryAfterSeconds?: number;
  status?: number;

  constructor(
    kind: ProviderErrorKind,
    message: string,
    options: { retryable?: boolean; outcomeUnknown?: boolean; retryAfterSeconds?: number; status?: number } = {},
  ) {
    super(message);
    this.name = "EmailProviderError";
    this.kind = kind;
    this.retryable = options.retryable ?? false;
    this.outcomeUnknown = options.outcomeUnknown ?? false;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.status = options.status;
  }
}

export interface OutboundEmail {
  recipientId: string;
  campaignId: string;
  to: string;
  subject: string;
  /** Original personalised body without the compliance footer. */
  body: string;
  html: string;
  text: string;
  unsubscribeUrl: string;
  idempotencyKey: string;
}

export interface ProviderSendResult {
  providerMessageId: string;
  providerThreadId?: string | null;
  updatedCredentialsEncrypted?: string;
}

export function describeProviderError(error: unknown): string {
  if (error instanceof EmailProviderError) return `[${error.kind}] ${error.message}`;
  if (error instanceof Error) return error.message;
  return String(error);
}
