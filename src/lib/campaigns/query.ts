import "server-only";
import type { CampaignStatus, RecipientStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { notFound } from "@/lib/errors";

export interface CampaignStats {
  total: number;
  pending: number;
  sending: number;
  sent: number;
  delivered: number;
  bounced: number;
  replied: number;
  positiveReplies: number;
  unsubscribed: number;
  failed: number;
  skipped: number;
  cancelled: number;
}

export function emptyStats(): CampaignStats {
  return {
    total: 0,
    pending: 0,
    sending: 0,
    sent: 0,
    delivered: 0,
    bounced: 0,
    replied: 0,
    positiveReplies: 0,
    unsubscribed: 0,
    failed: 0,
    skipped: 0,
    cancelled: 0,
  };
}

export function addStatusToStats(stats: CampaignStats, status: RecipientStatus, count: number) {
  stats.total += count;
  switch (status) {
    case "PENDING":
      stats.pending += count;
      break;
    case "SENDING":
      stats.sending += count;
      break;
    case "SENT":
      stats.sent += count;
      break;
    case "DELIVERED":
      stats.delivered += count;
      break;
    case "BOUNCED":
      stats.bounced += count;
      break;
    case "REPLIED":
      stats.replied += count;
      break;
    case "UNSUBSCRIBED":
      stats.unsubscribed += count;
      break;
    case "FAILED":
      stats.failed += count;
      break;
    case "SKIPPED":
      stats.skipped += count;
      break;
    case "CANCELLED":
      stats.cancelled += count;
      break;
  }
}

export async function listCampaigns(organizationId: string) {
  const [campaigns, statusRows, sentRows, positiveRows] = await Promise.all([
    prisma.campaign.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      include: {
        emailAccount: { select: { id: true, email: true, displayName: true, provider: true, status: true } },
        createdBy: { select: { id: true, name: true } },
      },
    }),
    prisma.campaignRecipient.groupBy({
      by: ["campaignId", "status"],
      where: { organizationId },
      _count: { _all: true },
    }),
    prisma.campaignRecipient.groupBy({
      by: ["campaignId"],
      where: { organizationId, sentAt: { not: null } },
      _count: { _all: true },
    }),
    prisma.campaignRecipient.groupBy({
      by: ["campaignId"],
      where: { organizationId, replySentiment: "POSITIVE" },
      _count: { _all: true },
    }),
  ]);

  const statsByCampaign = new Map<string, CampaignStats>();
  for (const row of statusRows) {
    const stats = statsByCampaign.get(row.campaignId) ?? emptyStats();
    addStatusToStats(stats, row.status, row._count._all);
    statsByCampaign.set(row.campaignId, stats);
  }
  const sentByCampaign = new Map(sentRows.map((row) => [row.campaignId, row._count._all]));
  const positiveByCampaign = new Map(positiveRows.map((row) => [row.campaignId, row._count._all]));

  return campaigns.map((campaign) => {
    const stats = statsByCampaign.get(campaign.id) ?? emptyStats();
    const sentActual = sentByCampaign.get(campaign.id) ?? 0;
    return {
      ...campaign,
      stats: {
        ...stats,
        // "Sent" counts every recipient accepted by a provider at least once.
        sent: sentActual,
        positiveReplies: positiveByCampaign.get(campaign.id) ?? 0,
      },
    };
  });
}

export type CampaignListItem = Awaited<ReturnType<typeof listCampaigns>>[number];

export async function getCampaignDetail(organizationId: string, campaignId: string) {
  const campaign = await prisma.campaign.findFirst({
    where: { id: campaignId, organizationId },
    include: {
      emailAccount: {
        select: {
          id: true,
          provider: true,
          email: true,
          displayName: true,
          status: true,
          dailyLimit: true,
          hourlyLimit: true,
          minIntervalSeconds: true,
          lastSyncAt: true,
          lastError: true,
        },
      },
      organization: {
        select: {
          id: true,
          name: true,
          senderCompanyName: true,
          complianceAddress: true,
          supportEmail: true,
          website: true,
          calendarLink: true,
          defaultStyle: true,
          timezone: true,
        },
      },
      createdBy: { select: { id: true, name: true } },
      recipients: {
        orderBy: [{ scheduledAt: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          prospectId: true,
          emailDraftId: true,
          email: true,
          subject: true,
          body: true,
          status: true,
          scheduledAt: true,
          lastAttemptAt: true,
          sentAt: true,
          deliveredAt: true,
          bouncedAt: true,
          repliedAt: true,
          failureReason: true,
          retryCount: true,
          maxRetries: true,
          providerMessageId: true,
          providerThreadId: true,
          replySentiment: true,
          replyExcerpt: true,
          createdAt: true,
          prospect: {
            select: {
              id: true,
              companyName: true,
              contactName: true,
              email: true,
              status: true,
              industry: true,
              country: true,
              priority: true,
            },
          },
          emailDraft: {
            select: { id: true, version: true, style: true, status: true, isCurrent: true, confidenceScore: true },
          },
        },
      },
    },
  });
  if (!campaign) throw notFound("Campaign not found.");

  const stats = emptyStats();
  for (const recipient of campaign.recipients) {
    addStatusToStats(stats, recipient.status, 1);
  }
  // "Sent" counts every recipient accepted by a provider at least once, regardless
  // of whether it later bounced, replied or unsubscribed.
  stats.sent = campaign.recipients.filter((recipient) => recipient.sentAt !== null).length;
  stats.positiveReplies = campaign.recipients.filter((recipient) => recipient.replySentiment === "POSITIVE").length;

  const activity = await prisma.activityLog.findMany({
    where: { organizationId, campaignId },
    orderBy: { createdAt: "desc" },
    take: 30,
    select: {
      id: true,
      action: true,
      description: true,
      createdAt: true,
      user: { select: { name: true } },
    },
  });

  return { campaign, stats, activity };
}

export type CampaignDetail = Awaited<ReturnType<typeof getCampaignDetail>>;

export const CAMPAIGN_STATUSES: CampaignStatus[] = ["DRAFT", "SCHEDULED", "ACTIVE", "PAUSED", "COMPLETED", "STOPPED"];
