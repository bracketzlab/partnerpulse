import "server-only";
import { prisma } from "@/lib/prisma";
import { badRequest, conflict, notFound } from "@/lib/errors";
import { logActivity } from "@/lib/audit";
import { isComplianceAddressConfigured } from "@/lib/email/send";
import { cancelPendingRecipients } from "@/lib/campaigns/processor";

function normalizeDate(value?: string | Date | null): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw badRequest("Enter a valid start date and time.");
  return date;
}

async function loadCampaign(organizationId: string, campaignId: string) {
  const campaign = await prisma.campaign.findFirst({
    where: { id: campaignId, organizationId },
    include: { emailAccount: true, organization: true },
  });
  if (!campaign) throw notFound("Campaign not found.");
  return campaign;
}

export interface CampaignActionResult {
  campaignId: string;
  status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "PAUSED" | "STOPPED" | "COMPLETED";
  processNow: boolean;
  cancelledRecipients?: number;
}

export async function startCampaign(input: {
  organizationId: string;
  userId: string;
  campaignId: string;
  startAt?: string | Date | null;
  ipAddress?: string;
}): Promise<CampaignActionResult> {
  const campaign = await loadCampaign(input.organizationId, input.campaignId);
  if (campaign.status !== "DRAFT") {
    if (campaign.status === "PAUSED") throw conflict("This campaign is paused. Use Resume to continue it.");
    if (campaign.status === "ACTIVE" || campaign.status === "SCHEDULED") {
      throw conflict("This campaign has already been started.");
    }
    throw conflict(`A ${campaign.status.toLowerCase()} campaign cannot be started again.`);
  }
  if (campaign.emailAccount.status !== "CONNECTED") {
    throw conflict(`Reconnect the sender account ${campaign.emailAccount.email} before starting this campaign.`);
  }
  if (!isComplianceAddressConfigured(campaign.organization)) {
    throw conflict("Add a registered postal address in Settings → Sender & compliance before sending campaigns.");
  }

  const now = new Date();
  let startAt = normalizeDate(input.startAt);
  if (startAt) {
    if (startAt.getTime() < now.getTime() - 30_000) {
      throw badRequest("The scheduled start time is in the past. Choose a future time or start immediately.");
    }
    if (startAt.getTime() < now.getTime() + 30_000) startAt = now;
  } else {
    startAt = now;
  }
  const isFuture = startAt.getTime() > now.getTime() + 2000;
  const nextStatus = isFuture ? "SCHEDULED" : "ACTIVE";

  const pending = await prisma.campaignRecipient.findMany({
    where: { campaignId: campaign.id, status: "PENDING" },
    include: {
      prospect: { select: { id: true, status: true, companyName: true, emailNormalized: true } },
      emailDraft: { select: { status: true, isCurrent: true } },
    },
  });
  if (!pending.length) throw conflict("This campaign has no queued recipients left.");

  const emailKeys = Array.from(
    new Set(pending.map((row) => row.prospect.emailNormalized).filter((value): value is string => Boolean(value))),
  );
  const [suppressions, unsubscribes] = emailKeys.length
    ? await Promise.all([
        prisma.suppressionList.findMany({
          where: { organizationId: input.organizationId, emailNormalized: { in: emailKeys } },
          select: { emailNormalized: true },
        }),
        prisma.unsubscribeRecord.findMany({
          where: { organizationId: input.organizationId, emailNormalized: { in: emailKeys } },
          select: { emailNormalized: true },
        }),
      ])
    : [[], []];
  const blockedEmails = new Set<string>([
    ...suppressions.map((row) => row.emailNormalized),
    ...unsubscribes.map((row) => row.emailNormalized),
  ]);

  const invalid: Array<{ id: string; reason: string }> = [];
  let validCount = 0;
  for (const recipient of pending) {
    const normalized = recipient.prospect.emailNormalized;
    if (recipient.emailDraft.status !== "APPROVED" || !recipient.emailDraft.isCurrent) {
      invalid.push({
        id: recipient.id,
        reason: "The source email is no longer the approved current version. Re-approve it and create a new campaign.",
      });
    } else if (["UNSUBSCRIBED", "BOUNCED", "ARCHIVED"].includes(recipient.prospect.status)) {
      invalid.push({ id: recipient.id, reason: `Prospect is marked ${recipient.prospect.status.toLowerCase()}.` });
    } else if (!normalized || blockedEmails.has(normalized)) {
      invalid.push({ id: recipient.id, reason: "Recipient is on the suppression or unsubscribe list." });
    } else {
      validCount += 1;
    }
  }

  if (validCount === 0) {
    // Leave no stale recipients queued if nothing is eligible.
    await prisma.campaignRecipient.updateMany({
      where: { campaignId: campaign.id, status: "PENDING" },
      data: { status: "CANCELLED", failureReason: "Not eligible at campaign start." },
    });
    throw conflict("No eligible recipients remain. Every queued email needs an approved current draft, an unsuppressed recipient and an active prospect.");
  }

  await prisma.$transaction(async (tx) => {
    const updated = await tx.campaign.updateMany({
      where: { id: campaign.id, status: "DRAFT" },
      data: {
        status: nextStatus,
        startAt,
        nextSendAt: startAt,
        pausedAt: null,
        stoppedAt: null,
        completedAt: null,
        lastError: null,
      },
    });
    if (updated.count !== 1) throw conflict("This campaign changed state. Refresh and try again.");

    if (invalid.length) {
      // Mark only the invalid rows; use individual updates because reasons differ.
      for (const item of invalid.slice(0, 500)) {
        await tx.campaignRecipient.updateMany({
          where: { id: item.id, campaignId: campaign.id, status: "PENDING" },
          data: { status: "CANCELLED", failureReason: item.reason },
        });
      }
    }

    await logActivity(
      {
        organizationId: input.organizationId,
        userId: input.userId,
        campaignId: campaign.id,
        action: isFuture ? "campaign.scheduled" : "campaign.started",
        entityType: "Campaign",
        entityId: campaign.id,
        description: isFuture
          ? `Scheduled campaign “${campaign.name}” for ${startAt.toISOString()}.`
          : `Started campaign “${campaign.name}” with ${validCount} eligible recipients.`,
        metadata: {
          startAt: startAt.toISOString(),
          validRecipients: validCount,
          skippedAtStart: invalid.length,
          accountId: campaign.emailAccountId,
        },
        ipAddress: input.ipAddress,
      },
      tx,
    );
  });

  return {
    campaignId: campaign.id,
    status: nextStatus,
    processNow: !isFuture,
    cancelledRecipients: invalid.length,
  };
}

export async function pauseCampaign(input: {
  organizationId: string;
  userId: string;
  campaignId: string;
  ipAddress?: string;
}): Promise<CampaignActionResult> {
  const campaign = await loadCampaign(input.organizationId, input.campaignId);
  if (!["ACTIVE", "SCHEDULED"].includes(campaign.status)) {
    throw conflict("Only active or scheduled campaigns can be paused.");
  }
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const updated = await tx.campaign.updateMany({
      where: { id: campaign.id, status: { in: ["ACTIVE", "SCHEDULED"] } },
      data: { status: "PAUSED", pausedAt: now, lastError: "Paused by user." },
    });
    if (updated.count !== 1) throw conflict("This campaign changed state. Refresh and try again.");
    await logActivity(
      {
        organizationId: input.organizationId,
        userId: input.userId,
        campaignId: campaign.id,
        action: "campaign.paused",
        entityType: "Campaign",
        entityId: campaign.id,
        description: `Paused campaign “${campaign.name}” manually.`,
        ipAddress: input.ipAddress,
      },
      tx,
    );
  });
  return { campaignId: campaign.id, status: "PAUSED", processNow: false };
}

export async function resumeCampaign(input: {
  organizationId: string;
  userId: string;
  campaignId: string;
  ipAddress?: string;
}): Promise<CampaignActionResult> {
  const campaign = await loadCampaign(input.organizationId, input.campaignId);
  if (campaign.status !== "PAUSED") throw conflict("Only paused campaigns can be resumed.");
  if (campaign.emailAccount.status !== "CONNECTED") {
    throw conflict(`Reconnect the sender account ${campaign.emailAccount.email} before resuming.`);
  }
  if (!isComplianceAddressConfigured(campaign.organization)) {
    throw conflict("Add a registered postal address in Settings → Sender & compliance before resuming.");
  }
  const pending = await prisma.campaignRecipient.count({
    where: { campaignId: campaign.id, status: { in: ["PENDING", "SENDING"] } },
  });
  if (pending === 0) throw conflict("This campaign has no pending recipients left to send.");

  const now = new Date();
  const nextSendAt = campaign.nextSendAt && campaign.nextSendAt.getTime() > now.getTime() ? campaign.nextSendAt : now;
  await prisma.$transaction(async (tx) => {
    const updated = await tx.campaign.updateMany({
      where: { id: campaign.id, status: "PAUSED" },
      data: { status: "ACTIVE", pausedAt: null, nextSendAt, lastError: null },
    });
    if (updated.count !== 1) throw conflict("This campaign changed state. Refresh and try again.");
    await logActivity(
      {
        organizationId: input.organizationId,
        userId: input.userId,
        campaignId: campaign.id,
        action: "campaign.resumed",
        entityType: "Campaign",
        entityId: campaign.id,
        description: `Resumed campaign “${campaign.name}”.`,
        ipAddress: input.ipAddress,
      },
      tx,
    );
  });
  return { campaignId: campaign.id, status: "ACTIVE", processNow: true };
}

export async function stopCampaign(input: {
  organizationId: string;
  userId: string;
  campaignId: string;
  ipAddress?: string;
}): Promise<CampaignActionResult> {
  const campaign = await loadCampaign(input.organizationId, input.campaignId);
  if (["COMPLETED", "STOPPED"].includes(campaign.status)) {
    throw conflict(`This campaign is already ${campaign.status.toLowerCase()}.`);
  }
  const now = new Date();
  let cancelledRecipients = 0;
  await prisma.$transaction(async (tx) => {
    const updated = await tx.campaign.updateMany({
      where: { id: campaign.id, status: { in: ["DRAFT", "SCHEDULED", "ACTIVE", "PAUSED"] } },
      data: { status: "STOPPED", stoppedAt: now, nextSendAt: null, lastError: null },
    });
    if (updated.count !== 1) throw conflict("This campaign changed state. Refresh and try again.");
    const cancelled = await cancelPendingRecipients(tx, campaign.id, "Campaign was stopped by a user.");
    cancelledRecipients = cancelled.count;
    await logActivity(
      {
        organizationId: input.organizationId,
        userId: input.userId,
        campaignId: campaign.id,
        action: "campaign.stopped",
        entityType: "Campaign",
        entityId: campaign.id,
        description: `Stopped campaign “${campaign.name}”${cancelledRecipients ? ` and cancelled ${cancelledRecipients} queued emails` : ""}.`,
        metadata: { cancelledRecipients },
        ipAddress: input.ipAddress,
      },
      tx,
    );
  });
  return { campaignId: campaign.id, status: "STOPPED", processNow: false, cancelledRecipients };
}
