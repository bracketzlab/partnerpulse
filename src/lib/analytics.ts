import "server-only";
import { prisma } from "@/lib/prisma";

export interface AnalyticsFilter {
  days?: number | null;
  campaignId?: string | null;
}

export interface CampaignPerformanceRow {
  id: string;
  name: string;
  status: string;
  account: { email: string; provider: string; displayName: string } | null;
  createdAt: string;
  total: number;
  queued: number;
  sent: number;
  delivered: number;
  bounced: number;
  replied: number;
  positiveReplies: number;
  failed: number;
  unsubscribed: number;
  replyRate: number;
  bounceRate: number;
  deliveryRate: number;
  lastSentAt: string | null;
}

export function rate(numerator: number, denominator: number): number {
  if (!denominator) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export async function getAnalytics(organizationId: string, filter: AnalyticsFilter = {}) {
  const days = filter.days && filter.days > 0 ? Math.min(365, Math.floor(filter.days)) : null;
  const since = days ? new Date(Date.now() - days * 24 * 60 * 60 * 1000) : null;
  const campaignId = filter.campaignId || null;
  const recipientScope = {
    organizationId,
    ...(campaignId ? { campaignId } : {}),
  };

  const [
    prospectTotal,
    importedCount,
    contactedProspects,
    repliedProspects,
    unsubscribedProspects,
    researchProspects,
    researchRuns,
    generatedProspects,
    draftCount,
    approvedCurrent,
    approvedEver,
    rejectedDrafts,
    sentCount,
    deliveredCount,
    bouncedCount,
    repliedCount,
    positiveReplyCount,
    negativeReplyCount,
    neutralReplyCount,
    failedCount,
    queuedCount,
    suppressedCount,
    unsubscribedCount,
    complaintCount,
    activeCampaigns,
    totalCampaigns,
    statusRows,
    campaigns,
    trendRecipients,
  ] = await Promise.all([
    prisma.prospect.count({ where: { organizationId } }),
    prisma.prospect.count({ where: { organizationId, importBatchId: { not: null } } }),
    prisma.prospect.count({ where: { organizationId, status: { in: ["CONTACTED", "REPLIED"] } } }),
    prisma.prospect.count({ where: { organizationId, status: "REPLIED" } }),
    prisma.prospect.count({ where: { organizationId, status: "UNSUBSCRIBED" } }),
    prisma.prospectResearch.findMany({
      where: { organizationId, status: { in: ["COMPLETED", "NEEDS_REVIEW"] }, ...(since ? { createdAt: { gte: since } } : {}) },
      distinct: ["prospectId"],
      select: { prospectId: true },
    }),
    prisma.prospectResearch.count({ where: { organizationId, ...(since ? { createdAt: { gte: since } } : {}) } }),
    prisma.emailDraft.findMany({
      where: { organizationId, ...(since ? { createdAt: { gte: since } } : {}) },
      distinct: ["prospectId"],
      select: { prospectId: true },
    }),
    prisma.emailDraft.count({ where: { organizationId, ...(since ? { createdAt: { gte: since } } : {}) } }),
    prisma.emailDraft.count({ where: { organizationId, status: "APPROVED", isCurrent: true, ...(campaignId ? { prospect: { campaignRecipients: { some: { campaignId } } } } : {}) } }),
    prisma.emailDraft.count({ where: { organizationId, approvedAt: { not: null }, ...(since ? { approvedAt: { gte: since } } : {}) } }),
    prisma.emailDraft.count({ where: { organizationId, status: "REJECTED", isCurrent: true } }),
    prisma.campaignRecipient.count({ where: { ...recipientScope, sentAt: { not: null, ...(since ? { gte: since } : {}) } } }),
    prisma.campaignRecipient.count({ where: { ...recipientScope, deliveredAt: { not: null, ...(since ? { gte: since } : {}) } } }),
    prisma.campaignRecipient.count({ where: { ...recipientScope, bouncedAt: { not: null, ...(since ? { gte: since } : {}) } } }),
    prisma.campaignRecipient.count({ where: { ...recipientScope, repliedAt: { not: null, ...(since ? { gte: since } : {}) } } }),
    prisma.campaignRecipient.count({ where: { ...recipientScope, repliedAt: { not: null, ...(since ? { gte: since } : {}) }, replySentiment: "POSITIVE" } }),
    prisma.campaignRecipient.count({ where: { ...recipientScope, repliedAt: { not: null, ...(since ? { gte: since } : {}) }, replySentiment: "NEGATIVE" } }),
    prisma.campaignRecipient.count({ where: { ...recipientScope, repliedAt: { not: null, ...(since ? { gte: since } : {}) }, replySentiment: "NEUTRAL" } }),
    prisma.campaignRecipient.count({ where: { ...recipientScope, status: "FAILED", ...(since ? { updatedAt: { gte: since } } : {}) } }),
    prisma.campaignRecipient.count({ where: { ...recipientScope, status: { in: ["PENDING", "SENDING"] } } }),
    prisma.suppressionList.count({ where: { organizationId } }),
    prisma.unsubscribeRecord.count({ where: { organizationId, ...(since ? { unsubscribedAt: { gte: since } } : {}) } }),
    prisma.suppressionList.count({ where: { organizationId, reason: "COMPLAINT" } }),
    prisma.campaign.count({ where: { organizationId, status: { in: ["ACTIVE", "SCHEDULED"] } } }),
    prisma.campaign.count({ where: { organizationId } }),
    prisma.campaignRecipient.groupBy({
      by: ["campaignId", "status"],
      where: { organizationId },
      _count: { _all: true },
    }),
    prisma.campaign.findMany({
      where: { organizationId, ...(campaignId ? { id: campaignId } : {}) },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        status: true,
        createdAt: true,
        lastSentAt: true,
        emailAccount: { select: { email: true, provider: true, displayName: true } },
      },
    }),
    prisma.campaignRecipient.findMany({
      where: {
        ...recipientScope,
        OR: [{ sentAt: { gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) } }, { repliedAt: { gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) } }],
      },
      select: { sentAt: true, repliedAt: true, replySentiment: true },
    }),
  ]);

  const statusMap = new Map<string, Map<string, number>>();
  for (const row of statusRows) {
    const map = statusMap.get(row.campaignId) ?? new Map<string, number>();
    map.set(row.status, row._count._all);
    statusMap.set(row.campaignId, map);
  }

  const campaignPerformance: CampaignPerformanceRow[] = campaigns.map((campaign) => {
    const map = statusMap.get(campaign.id) ?? new Map<string, number>();
    const total = Array.from(map.values()).reduce((sum, value) => sum + value, 0);
    const bounced = map.get("BOUNCED") ?? 0;
    const replied = map.get("REPLIED") ?? 0;
    const delivered = map.get("DELIVERED") ?? 0;
    const pending = (map.get("PENDING") ?? 0) + (map.get("SENDING") ?? 0);
    // Statuses that imply the email was accepted by the provider at least once.
    const sentStatuses = ["SENT", "DELIVERED", "BOUNCED", "REPLIED", "UNSUBSCRIBED"].reduce((sum, key) => sum + (map.get(key) ?? 0), 0);
    const sent = Math.max(sentStatuses, 0);
    return {
      id: campaign.id,
      name: campaign.name,
      status: campaign.status,
      account: campaign.emailAccount,
      createdAt: campaign.createdAt.toISOString(),
      total,
      queued: pending,
      sent,
      delivered,
      bounced,
      replied,
      positiveReplies: 0,
      failed: (map.get("FAILED") ?? 0),
      unsubscribed: map.get("UNSUBSCRIBED") ?? 0,
      replyRate: rate(replied, sent),
      bounceRate: rate(bounced, sent),
      deliveryRate: rate(delivered, sent),
      lastSentAt: campaign.lastSentAt ? campaign.lastSentAt.toISOString() : null,
    };
  });

  // Positive reply counts per campaign for the performance table.
  const positiveRows = await prisma.campaignRecipient.groupBy({
    by: ["campaignId"],
    where: { organizationId, replySentiment: "POSITIVE" },
    _count: { _all: true },
  });
  const positiveMap = new Map(positiveRows.map((row) => [row.campaignId, row._count._all]));
  for (const row of campaignPerformance) row.positiveReplies = positiveMap.get(row.id) ?? 0;

  // 14-day outbound trend.
  const trend: Array<{ date: string; sent: number; replied: number }> = [];
  const trendMap = new Map<string, { sent: number; replied: number }>();
  for (let i = 13; i >= 0; i -= 1) {
    const key = dayKey(new Date(Date.now() - i * 24 * 60 * 60 * 1000));
    trendMap.set(key, { sent: 0, replied: 0 });
  }
  for (const row of trendRecipients) {
    if (row.sentAt) {
      const entry = trendMap.get(dayKey(row.sentAt));
      if (entry) entry.sent += 1;
    }
    if (row.repliedAt) {
      const entry = trendMap.get(dayKey(row.repliedAt));
      if (entry) entry.replied += 1;
    }
  }
  for (const [date, counts] of trendMap.entries()) trend.push({ date, ...counts });

  const sent = sentCount;
  const replied = repliedCount;

  return {
    generatedAt: new Date().toISOString(),
    filter: { days, campaignId },
    totals: {
      prospects: prospectTotal,
      imported: importedCount,
      contacted: contactedProspects,
      repliedProspects,
      unsubscribedProspects,
    },
    funnel: {
      imported: importedCount,
      researched: researchProspects.length,
      generated: generatedProspects.length,
      approved: approvedCurrent,
      sent,
      delivered: deliveredCount,
      bounced: bouncedCount,
      replied,
      positiveReplies: positiveReplyCount,
      unsubscribed: unsubscribedCount,
    },
    engagement: {
      sent,
      delivered: deliveredCount,
      bounced: bouncedCount,
      replied,
      positiveReplies: positiveReplyCount,
      neutralReplies: neutralReplyCount,
      negativeReplies: negativeReplyCount,
      failed: failedCount,
      queued: queuedCount,
      unsubscribed: unsubscribedCount,
      suppressed: suppressedCount,
      complaints: complaintCount,
      replyRate: rate(replied, sent),
      positiveReplyRate: rate(positiveReplyCount, sent),
      bounceRate: rate(bouncedCount, sent),
      deliveryRate: rate(deliveredCount, sent),
      unsubscribeRate: rate(unsubscribedCount, sent),
    },
    research: {
      researchedProspects: researchProspects.length,
      runs: researchRuns,
    },
    drafts: {
      generatedProspects: generatedProspects.length,
      totalGenerated: draftCount,
      approvedCurrent,
      approvedEver,
      rejectedCurrent: rejectedDrafts,
      approvalRate: rate(approvedEver, draftCount),
    },
    campaigns: {
      total: totalCampaigns,
      active: activeCampaigns,
      performance: campaignPerformance,
    },
    trend,
    // Open tracking is intentionally not reported: opens cannot be measured
    // reliably (or without harming deliverability) across Gmail API and Resend.
    trackingNotes: {
      opens: "Not tracked — no open pixels or link rewriting are used, so no open-rate claims are made.",
      gmailDelivery: "Gmail API does not return delivery receipts; delivery and bounces are inferred from thread notifications where available.",
      resendDelivery: "Resend delivery, bounce and complaint events are captured through signed webhooks.",
    },
  };
}

export type AnalyticsData = Awaited<ReturnType<typeof getAnalytics>>;
