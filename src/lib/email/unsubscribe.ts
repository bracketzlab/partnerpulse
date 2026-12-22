import "server-only";
import { prisma } from "@/lib/prisma";
import { verifyUnsubscribeToken } from "@/lib/tokens";
import { badRequest, notFound } from "@/lib/errors";
import { logActivity } from "@/lib/audit";
import type { UnsubscribeSource } from "@prisma/client";

export interface UnsubscribeResult {
  email: string;
  organizationName: string;
  alreadyUnsubscribed: boolean;
}

export async function processUnsubscribe(input: {
  token: string;
  source: UnsubscribeSource;
  reason?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<UnsubscribeResult> {
  const recipientId = verifyUnsubscribeToken(input.token);
  if (!recipientId) {
    throw badRequest("This unsubscribe link is invalid. Please use the link from the most recent email you received.");
  }

  const recipient = await prisma.campaignRecipient.findUnique({
    where: { id: recipientId },
    include: {
      campaign: {
        include: {
          organization: { select: { id: true, name: true } },
          emailAccount: { select: { provider: true } },
        },
      },
    },
  });
  if (!recipient) throw notFound("This unsubscribe link is no longer valid.");

  const email = recipient.email.trim();
  const emailNormalized = email.toLowerCase();
  const { organizationId, prospectId, campaignId } = recipient;

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.unsubscribeRecord.findUnique({
      where: { organizationId_emailNormalized: { organizationId, emailNormalized } },
    });

    await tx.unsubscribeRecord.upsert({
      where: { organizationId_emailNormalized: { organizationId, emailNormalized } },
      create: {
        organizationId,
        prospectId,
        campaignRecipientId: recipient.id,
        email,
        emailNormalized,
        source: input.source,
        reason: input.reason?.slice(0, 1000) ?? null,
        ipAddress: input.ipAddress?.slice(0, 100) ?? null,
        userAgent: input.userAgent?.slice(0, 300) ?? null,
      },
      update: {},
    });

    const existingSuppression = await tx.suppressionList.findUnique({
      where: { organizationId_emailNormalized: { organizationId, emailNormalized } },
    });
    if (!existingSuppression) {
      await tx.suppressionList.create({
        data: {
          organizationId,
          email,
          emailNormalized,
          reason: "UNSUBSCRIBED",
          notes: "Added automatically from an unsubscribe request.",
        },
      });
    }

    await tx.campaignRecipient.update({
      where: { id: recipient.id },
      data: { status: "UNSUBSCRIBED" },
    });

    // Do not contact this address again from any other queued campaign.
    await tx.campaignRecipient.updateMany({
      where: { organizationId, email: { equals: email, mode: "insensitive" }, status: "PENDING", id: { not: recipient.id } },
      data: { status: "SKIPPED", failureReason: "Recipient unsubscribed before this email was sent." },
    });

    if (prospectId) {
      await tx.prospect.update({ where: { id: prospectId }, data: { status: "UNSUBSCRIBED" } });
    }

    await tx.emailEvent.upsert({
      where: { eventKey: `unsubscribe:${recipient.id}` },
      create: {
        organizationId,
        prospectId,
        campaignId,
        campaignRecipientId: recipient.id,
        type: "UNSUBSCRIBED",
        provider: recipient.campaign.emailAccount.provider,
        eventKey: `unsubscribe:${recipient.id}`,
        occurredAt: new Date(),
        metadata: { source: input.source },
      },
      update: {},
    });

    await logActivity(
      {
        organizationId,
        prospectId,
        campaignId,
        action: "recipient.unsubscribed",
        entityType: "CampaignRecipient",
        entityId: recipient.id,
        description: `${email} unsubscribed${input.source === "ONE_CLICK" ? " via one-click" : ""} and was added to the suppression list.`,
        metadata: { source: input.source },
        ipAddress: input.ipAddress ?? undefined,
      },
      tx,
    );

    return { alreadyUnsubscribed: Boolean(existing) };
  });

  return {
    email,
    organizationName: recipient.campaign.organization.name,
    alreadyUnsubscribed: result.alreadyUnsubscribed,
  };
}
