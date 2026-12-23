import "server-only";
import type { EmailAccount, Organization } from "@prisma/client";
import { getEmailPublicAppUrl } from "@/lib/env";
import { signUnsubscribeToken } from "@/lib/tokens";
import { buildOutboundContent } from "@/lib/email/mime";
import { decryptAccountCredentials, type GmailCredentials, type ResendCredentials } from "@/lib/email/accounts";
import { sendViaGmail } from "@/lib/email/gmail";
import { sendViaResend } from "@/lib/email/resend";
import { sendViaSmtp } from "@/lib/email/smtp";
import type { OutboundEmail, ProviderSendResult } from "@/lib/email/types";

export function buildUnsubscribeUrl(recipientId: string): string {
  const token = signUnsubscribeToken(recipientId);
  // GET redirects to the confirmation page; POST from a mailbox provider performs
  // RFC 8058 one-click unsubscribe.
  return `${getEmailPublicAppUrl()}/api/unsubscribe?token=${encodeURIComponent(token)}`;
}

export function isComplianceAddressConfigured(organization: Pick<Organization, "complianceAddress">): boolean {
  const value = (organization.complianceAddress || "").toLowerCase();
  if (value.trim().length < 10) return false;
  return !value.includes("not configured") && !value.includes("configure your registered") && !value.includes("add registered");
}

export function buildOutboundEmail(args: {
  recipient: { id: string; campaignId: string; email: string; subject: string; body: string; idempotencyKey: string };
  organization: Pick<Organization, "name" | "senderCompanyName" | "complianceAddress" | "supportEmail">;
}): OutboundEmail {
  const { recipient, organization } = args;
  const unsubscribeUrl = buildUnsubscribeUrl(recipient.id);
  const content = buildOutboundContent({
    body: recipient.body,
    footer: {
      organizationName: organization.name,
      senderCompanyName: organization.senderCompanyName,
      complianceAddress: organization.complianceAddress,
      supportEmail: organization.supportEmail,
      unsubscribeUrl,
    },
  });
  return {
    recipientId: recipient.id,
    campaignId: recipient.campaignId,
    to: recipient.email,
    subject: recipient.subject,
    body: recipient.body,
    html: content.html,
    text: content.text,
    unsubscribeUrl,
    idempotencyKey: recipient.idempotencyKey,
  };
}

export async function deliverViaProvider(args: {
  account: EmailAccount;
  message: OutboundEmail;
}): Promise<ProviderSendResult> {
  if (args.account.provider === "SMTP") {
    return sendViaSmtp({ account: args.account, message: args.message });
  }
  const credentials = decryptAccountCredentials(args.account);
  if (args.account.provider === "GMAIL") {
    return sendViaGmail({
      account: args.account,
      credentials: credentials as GmailCredentials,
      message: args.message,
    });
  }
  return sendViaResend({
    account: args.account,
    credentials: credentials as ResendCredentials,
    message: args.message,
  });
}
