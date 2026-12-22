import "server-only";
import type { Prisma, ProspectStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const ELIGIBLE_PROSPECT_STATUSES = ["NEW", "RESEARCH_PENDING", "RESEARCHED", "NEEDS_REVIEW", "READY"] as const;

export interface IneligibleProspect {
  id: string;
  companyName: string;
  reason: string;
}

export async function findIneligibleForCampaign(input: {
  organizationId: string;
  prospectIds: string[];
  excludeCampaignId?: string;
}) {
  const uniqueIds = Array.from(new Set(input.prospectIds));
  const prospects = await prisma.prospect.findMany({
    where: { organizationId: input.organizationId, id: { in: uniqueIds } },
    select: {
      id: true,
      companyName: true,
      status: true,
      email: true,
      emailNormalized: true,
      drafts: {
        where: { isCurrent: true, status: "APPROVED" },
        orderBy: { version: "desc" },
        take: 1,
        select: { id: true, subject: true, body: true },
      },
    },
  });

  const foundIds = new Set(prospects.map((prospect) => prospect.id));
  const missingIds = uniqueIds.filter((id) => !foundIds.has(id));

  const emailKeys = Array.from(
    new Set(prospects.map((prospect) => prospect.emailNormalized).filter((value): value is string => Boolean(value))),
  );

  const [suppressions, unsubscribes, queued] = await Promise.all([
    emailKeys.length
      ? prisma.suppressionList.findMany({
          where: { organizationId: input.organizationId, emailNormalized: { in: emailKeys } },
          select: { emailNormalized: true },
        })
      : [],
    emailKeys.length
      ? prisma.unsubscribeRecord.findMany({
          where: { organizationId: input.organizationId, emailNormalized: { in: emailKeys } },
          select: { emailNormalized: true },
        })
      : [],
    uniqueIds.length
      ? prisma.campaignRecipient.findMany({
          where: {
            organizationId: input.organizationId,
            prospectId: { in: uniqueIds },
            status: { in: ["PENDING", "SENDING"] },
            campaign: {
              status: { in: ["DRAFT", "SCHEDULED", "ACTIVE", "PAUSED"] },
              ...(input.excludeCampaignId ? { id: { not: input.excludeCampaignId } } : {}),
            },
          },
          select: { prospectId: true, campaign: { select: { name: true } } },
        })
      : [],
  ]);

  const blockedEmails = new Set<string>([
    ...suppressions.map((row) => row.emailNormalized),
    ...unsubscribes.map((row) => row.emailNormalized),
  ]);
  const queuedByProspect = new Map<string, string>();
  for (const row of queued) {
    if (!queuedByProspect.has(row.prospectId)) queuedByProspect.set(row.prospectId, row.campaign.name);
  }

  const ineligible: IneligibleProspect[] = [];
  for (const prospect of prospects) {
    if (!ELIGIBLE_PROSPECT_STATUSES.includes(prospect.status as (typeof ELIGIBLE_PROSPECT_STATUSES)[number])) {
      ineligible.push({
        id: prospect.id,
        companyName: prospect.companyName,
        reason:
          prospect.status === "CONTACTED" || prospect.status === "REPLIED"
            ? "This prospect has already been contacted. Create a new, separately approved follow-up campaign if needed."
            : `Prospect status is ${prospect.status.toLowerCase().replace(/_/g, " ")}.`,
      });
      continue;
    }
    if (!prospect.email || !prospect.emailNormalized) {
      ineligible.push({ id: prospect.id, companyName: prospect.companyName, reason: "No valid recipient email address." });
      continue;
    }
    if (blockedEmails.has(prospect.emailNormalized)) {
      ineligible.push({
        id: prospect.id,
        companyName: prospect.companyName,
        reason: "Recipient is on the suppression or unsubscribe list.",
      });
      continue;
    }
    if (queuedByProspect.has(prospect.id)) {
      ineligible.push({
        id: prospect.id,
        companyName: prospect.companyName,
        reason: `Already queued in the campaign “${queuedByProspect.get(prospect.id)}”.`,
      });
      continue;
    }
    const draft = prospect.drafts[0];
    if (!draft || !draft.subject.trim() || !draft.body.trim()) {
      ineligible.push({
        id: prospect.id,
        companyName: prospect.companyName,
        reason: "No approved current email draft.",
      });
      continue;
    }
  }

  return { prospects, ineligible, missingIds };
}

export interface EligibleProspect {
  id: string;
  companyName: string;
  contactName: string | null;
  email: string;
  country: string | null;
  industry: string | null;
  priority: string;
  status: string;
  emailDraftId: string;
  subject: string;
  draftStyle: string;
  confidenceScore: number;
  draftVersion: number;
}

/**
 * Prospects that can be added to a new campaign right now: eligible status,
 * valid email, current approved draft, not suppressed/unsubscribed, and not
 * already queued in another campaign.
 */
export async function listEligibleProspects(input: {
  organizationId: string;
  search?: string;
  excludeCampaignId?: string;
}): Promise<EligibleProspect[]> {
  const where: Prisma.ProspectWhereInput = {
    organizationId: input.organizationId,
    status: { in: [...ELIGIBLE_PROSPECT_STATUSES] },
    emailNormalized: { not: null },
  };
  if (input.search?.trim()) {
    const q = input.search.trim();
    where.OR = [
      { companyName: { contains: q, mode: "insensitive" } },
      { contactName: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
    ];
  }

  const prospects = await prisma.prospect.findMany({
    where,
    orderBy: { companyName: "asc" },
    take: 500,
    select: {
      id: true,
      companyName: true,
      contactName: true,
      email: true,
      emailNormalized: true,
      country: true,
      industry: true,
      priority: true,
      status: true,
      drafts: {
        where: { isCurrent: true, status: "APPROVED" },
        orderBy: { version: "desc" },
        take: 1,
        select: { id: true, subject: true, style: true, confidenceScore: true, version: true },
      },
    },
  });

  const withDraft = prospects.filter((prospect) => prospect.email && prospect.drafts.length > 0);
  const emails = Array.from(new Set(withDraft.map((p) => p.emailNormalized!).filter(Boolean)));
  const ids = withDraft.map((p) => p.id);
  if (!ids.length) return [];

  const [suppressions, unsubscribes, queued] = await Promise.all([
    emails.length
      ? prisma.suppressionList.findMany({
          where: { organizationId: input.organizationId, emailNormalized: { in: emails } },
          select: { emailNormalized: true },
        })
      : [],
    emails.length
      ? prisma.unsubscribeRecord.findMany({
          where: { organizationId: input.organizationId, emailNormalized: { in: emails } },
          select: { emailNormalized: true },
        })
      : [],
    prisma.campaignRecipient.findMany({
      where: {
        organizationId: input.organizationId,
        prospectId: { in: ids },
        status: { in: ["PENDING", "SENDING"] },
        campaign: {
          status: { in: ["DRAFT", "SCHEDULED", "ACTIVE", "PAUSED"] },
          ...(input.excludeCampaignId ? { id: { not: input.excludeCampaignId } } : {}),
        },
      },
      select: { prospectId: true },
    }),
  ]);

  const blocked = new Set<string>([
    ...suppressions.map((row) => row.emailNormalized),
    ...unsubscribes.map((row) => row.emailNormalized),
  ]);
  const queuedIds = new Set(queued.map((row) => row.prospectId));

  return withDraft
    .filter((prospect) => {
      const email = prospect.emailNormalized;
      if (!email || blocked.has(email) || queuedIds.has(prospect.id)) return false;
      const draft = prospect.drafts[0];
      return Boolean(draft && draft.subject.trim());
    })
    .map((prospect) => {
      const draft = prospect.drafts[0];
      return {
        id: prospect.id,
        companyName: prospect.companyName,
        contactName: prospect.contactName,
        email: prospect.email as string,
        country: prospect.country,
        industry: prospect.industry,
        priority: prospect.priority,
        status: prospect.status as ProspectStatus,
        emailDraftId: draft.id,
        subject: draft.subject,
        draftStyle: draft.style,
        confidenceScore: draft.confidenceScore,
        draftVersion: draft.version,
      };
    });
}
