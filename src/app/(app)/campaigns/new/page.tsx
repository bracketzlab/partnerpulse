import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { isComplianceAddressConfigured } from "@/lib/email/send";
import { ensureSmtpAccountForOrganization } from "@/lib/email/accounts";
import { PageHeader } from "@/components/layout/page-header";
import { CampaignWizard, type WizardAccount } from "./campaign-wizard";

export const metadata: Metadata = { title: "New campaign" };
export const dynamic = "force-dynamic";

export default async function NewCampaignPage() {
  const session = await requireUser();
  const organizationId = session.user.organizationId;
  await ensureSmtpAccountForOrganization(organizationId);
  const [accounts, organization] = await Promise.all([
    prisma.emailAccount.findMany({
      where: { organizationId },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
      select: {
        id: true,
        provider: true,
        email: true,
        displayName: true,
        status: true,
        isDefault: true,
        dailyLimit: true,
        hourlyLimit: true,
        minIntervalSeconds: true,
      },
    }),
    prisma.organization.findUnique({
      where: { id: organizationId },
      select: { complianceAddress: true, timezone: true },
    }),
  ]);

  const wizardAccounts: WizardAccount[] = accounts.map((account) => ({ ...account }));

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Campaign builder"
        title="New campaign"
        description="Choose a connected sender, select prospects with current approved emails, and set a conservative sending pace. The campaign starts as a draft until you start or schedule it."
      />
      <CampaignWizard
        accounts={wizardAccounts}
        complianceConfigured={organization ? isComplianceAddressConfigured(organization) : false}
        timezone={organization?.timezone || "Australia/Sydney"}
      />
    </div>
  );
}
