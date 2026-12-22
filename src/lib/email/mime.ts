export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
}

export function encodeHeaderWord(value: string): string {
  const safe = sanitizeHeaderValue(value);
  if (/^[\x20-\x7E]*$/.test(safe)) return safe;
  return `=?UTF-8?B?${Buffer.from(safe, "utf8").toString("base64")}?=`;
}

export function formatFromHeader(displayName: string, email: string): string {
  const name = sanitizeHeaderValue(displayName).replace(/["\\]/g, "");
  return `${encodeHeaderWord(name)} <${sanitizeHeaderValue(email)}>`;
}

export interface ComplianceFooterInput {
  organizationName: string;
  senderCompanyName: string;
  complianceAddress: string;
  supportEmail: string;
  unsubscribeUrl: string;
}

export function buildFooter(input: ComplianceFooterInput): { text: string; html: string } {
  const text = [
    "—",
    `${input.senderCompanyName} · ${input.complianceAddress}`,
    `You are receiving this business introduction because we believe it may be relevant to your role. If you would prefer not to hear from us again, unsubscribe here: ${input.unsubscribeUrl}`,
    `Questions or corrections? Contact ${input.supportEmail}.`,
  ].join("\n");

  const html = `
<div style="margin-top:32px;padding-top:16px;border-top:1px solid #d7dee8;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#5b6b82;">
  <p style="margin:0 0 4px;"><strong style="color:#1a2c46;">${escapeHtml(input.senderCompanyName)}</strong> · ${escapeHtml(input.complianceAddress)}</p>
  <p style="margin:0 0 4px;">You are receiving this business introduction because we believe it may be relevant to your role.</p>
  <p style="margin:0;">Prefer not to hear from us again? <a href="${escapeHtml(input.unsubscribeUrl)}" style="color:#1f6feb;text-decoration:underline;">Unsubscribe here</a>. Questions or corrections? <a href="mailto:${escapeHtml(input.supportEmail)}" style="color:#1f6feb;text-decoration:underline;">${escapeHtml(input.supportEmail)}</a></p>
</div>`.trim();

  return { text, html };
}

export function bodyToHtml(body: string): string {
  const paragraphs = body
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) => `<p style="margin:0 0 16px;">${escapeHtml(paragraph).replace(/\n/g, "<br />")}</p>`)
    .join("\n");

  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.65;color:#1a2c46;max-width:620px;">${paragraphs}</div>`;
}

/**
 * Builds a compliant plain-text email, HTML alternative and MIME message.
 * The personalised body is preserved verbatim; the footer is appended at send time.
 */
export function buildOutboundContent(args: {
  body: string;
  footer: ComplianceFooterInput;
}): { text: string; html: string; footerText: string } {
  const footer = buildFooter(args.footer);
  const text = `${args.body.trim()}\n\n${footer.text}`;
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#ffffff;">${bodyToHtml(args.body)}${footer.html}</body></html>`;
  return { text, html, footerText: footer.text };
}

/**
 * RFC 5322 message for Gmail's `messages.send` endpoint. base64url encoded.
 */
export function buildGmailRawMessage(args: {
  fromName: string;
  fromEmail: string;
  to: string;
  subject: string;
  text: string;
  unsubscribeUrl: string;
  date?: Date;
}): string {
  const to = sanitizeHeaderValue(args.to);
  const from = formatFromHeader(args.fromName, args.fromEmail);
  const subject = encodeHeaderWord(args.subject);
  const date = (args.date ?? new Date()).toUTCString();
  const bodyBase64 = Buffer.from(args.text, "utf8")
    .toString("base64")
    .replace(/.{1,76}/g, "$&\r\n")
    .trimEnd();

  const lines = [
    `From: ${from}`,
    `To: <${to}>`,
    `Subject: ${subject}`,
    `Date: ${date}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    `List-Unsubscribe: <${sanitizeHeaderValue(args.unsubscribeUrl)}>`,
    "List-Unsubscribe-Post: List-Unsubscribe=One-Click",
    "Auto-Submitted: auto-generated",
    "",
    bodyBase64,
  ];
  return Buffer.from(lines.join("\r\n"), "utf8").toString("base64url");
}
