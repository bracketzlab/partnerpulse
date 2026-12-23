import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getAiProvider, isSmtpConfigured } from "@/lib/env";
import { isGmailConfigured } from "@/lib/email/gmail";
import { PageHeader } from "@/components/layout/page-header";
import { EmailAccountsView } from "./email-accounts-view";

export const metadata: Metadata = { title: "Email Accounts" };
export const dynamic = "force-dynamic";

export default async function EmailAccountsPage() {
  const session = await requireUser();

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Sending identities"
        title="Email Accounts"
        description="Connect the mailboxes and senders PartnerPulse is allowed to send from. Credentials are encrypted at rest and never returned to the browser. Only connected accounts can send campaigns."
      />
      <EmailAccountsView
        role={session.user.role}
        initialCapabilities={{
          gmailOAuth: isGmailConfigured(),
          resend: true,
          smtp: isSmtpConfigured(),
          aiProvider: getAiProvider(),
        }}
      />
    </div>
  );
}
