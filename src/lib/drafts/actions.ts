import "server-only";
import type { EmailDraft, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { conflict, notFound, unprocessable } from "@/lib/errors";
import { logActivity } from "@/lib/audit";

const PLACEHOLDER_PATTERN =
  /\{\{[^}]*\}\}|\[(?:name|company|contact|first|last|full|your|role|title|email|country|industry)[^\]]*\]/i;

const CLOSED_PROSPECT_STATUSES = new Set(["UNSUBSCRIBED", "BOUNCED", "ARCHIVED"]);

async function cancelPendingRecipientsForDraft(
  tx: Prisma.TransactionClient,
  args: { organizationId: string; draftId: string; reason: string },
) {
  const result = await tx.campaignRecipient.updateMany({
    where: { organizationId: args.organizationId, emailDraftId: args.draftId, status: "PENDING" },
    data: { status: "CANCELLED", failureReason: args.reason },
  });
  return result.count;
}

export async function approveDraft(input: {
  organizationId: string;
  userId: string;
  draftId: string;
  ipAddress?: string;
}): Promise<{ draft: EmailDraft; alreadyApproved: boolean }> {
  const draft = await prisma.emailDraft.findFirst({
    where: { id: input.draftId, organizationId: input.organizationId },
    include: { prospect: true, research: { select: { status: true } } },
  });
  if (!draft) throw notFound("Email draft not found.");
  if (!draft.isCurrent) throw conflict("Only the current version of an email can be approved.");
  if (draft.status === "APPROVED") return { draft, alreadyApproved: true };

  const prospect = draft.prospect;
  if (!prospect.email || !prospect.emailNormalized) {
    throw unprocessable("Add a valid recipient email to the prospect before approving this email.");
  }
  if (CLOSED_PROSPECT_STATUSES.has(prospect.status)) {
    throw conflict(`This prospect is marked ${prospect.status.toLowerCase().replace(/_/g, " ")} and cannot be approved for outreach.`);
  }
  if (!draft.research || draft.research.status !== "COMPLETED") {
    throw conflict("The research behind this email is not marked complete. Rerun research and regenerate the email before approving.");
  }
  if (!draft.subject.trim() || !draft.body.trim()) {
    throw unprocessable("Subject and email body cannot be empty.");
  }
  if (PLACEHOLDER_PATTERN.test(draft.subject) || PLACEHOLDER_PATTERN.test(draft.body)) {
    throw unprocessable("Resolve placeholders such as [Name] or {{company}} before approving this email.");
  }

  const [suppression, unsubscribe] = await Promise.all([
    prisma.suppressionList.findUnique({
      where: { organizationId_emailNormalized: { organizationId: input.organizationId, emailNormalized: prospect.emailNormalized } },
      select: { id: true },
    }),
    prisma.unsubscribeRecord.findUnique({
      where: { organizationId_emailNormalized: { organizationId: input.organizationId, emailNormalized: prospect.emailNormalized } },
      select: { id: true },
    }),
  ]);
  if (suppression || unsubscribe) {
    throw conflict("This email address is on the suppression or unsubscribe list and cannot be approved for outreach.");
  }

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.emailDraft.update({
      where: { id: draft.id },
      data: {
        status: "APPROVED",
        approvedByUserId: input.userId,
        approvedAt: now,
        rejectedAt: null,
        rejectionReason: null,
      },
    });
    await tx.prospect.updateMany({
      where: { id: prospect.id, status: { in: ["NEW", "RESEARCH_PENDING", "RESEARCHED", "NEEDS_REVIEW", "READY"] } },
      data: { status: "READY" },
    });
    await logActivity(
      {
        organizationId: input.organizationId,
        userId: input.userId,
        prospectId: prospect.id,
        action: "draft.approved",
        entityType: "EmailDraft",
        entityId: draft.id,
        description: `Approved email v${draft.version} for ${prospect.companyName}: “${draft.subject.slice(0, 120)}”.`,
        metadata: { draftId: draft.id, version: draft.version },
        ipAddress: input.ipAddress,
      },
      tx,
    );
    return result;
  });

  return { draft: updated, alreadyApproved: false };
}

export async function rejectDraft(input: {
  organizationId: string;
  userId: string;
  draftId: string;
  reason?: string | null;
  ipAddress?: string;
}): Promise<{ draft: EmailDraft; alreadyRejected: boolean; cancelledRecipients: number }> {
  const draft = await prisma.emailDraft.findFirst({
    where: { id: input.draftId, organizationId: input.organizationId },
    include: { prospect: { select: { id: true, companyName: true, status: true } } },
  });
  if (!draft) throw notFound("Email draft not found.");
  if (!draft.isCurrent) throw conflict("Only the current version of an email can be rejected.");
  if (draft.status === "REJECTED") return { draft, alreadyRejected: true, cancelledRecipients: 0 };

  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.emailDraft.update({
      where: { id: draft.id },
      data: {
        status: "REJECTED",
        rejectedAt: now,
        rejectionReason: input.reason?.trim() || null,
        approvedByUserId: null,
        approvedAt: null,
      },
    });
    const cancelled = await cancelPendingRecipientsForDraft(tx, {
      organizationId: input.organizationId,
      draftId: draft.id,
      reason: "Email draft was rejected and requires re-approval.",
    });
    if (draft.prospect.status === "READY") {
      await tx.prospect.updateMany({ where: { id: draft.prospectId, status: "READY" }, data: { status: "RESEARCHED" } });
    }
    await logActivity(
      {
        organizationId: input.organizationId,
        userId: input.userId,
        prospectId: draft.prospectId,
        action: "draft.rejected",
        entityType: "EmailDraft",
        entityId: draft.id,
        description: `Rejected email v${draft.version} for ${draft.prospect.companyName}${input.reason ? `: ${input.reason.slice(0, 200)}` : "."}`,
        metadata: { draftId: draft.id, version: draft.version, cancelledQueuedRecipients: cancelled },
        ipAddress: input.ipAddress,
      },
      tx,
    );
    return { draft: updated, cancelledRecipients: cancelled };
  });

  return { ...result, alreadyRejected: false };
}

export async function updateDraft(input: {
  organizationId: string;
  userId: string;
  draftId: string;
  subject?: string;
  body?: string;
  ipAddress?: string;
}): Promise<EmailDraft> {
  const draft = await prisma.emailDraft.findFirst({
    where: { id: input.draftId, organizationId: input.organizationId },
    include: { prospect: { select: { id: true, companyName: true } } },
  });
  if (!draft) throw notFound("Email draft not found.");
  if (!draft.isCurrent) throw conflict("Only the current version of an email can be edited. Regenerate a new draft instead.");

  const nextSubject = input.subject !== undefined ? input.subject.trim() : draft.subject;
  const nextBody = input.body !== undefined ? input.body.replace(/\r\n/g, "\n").trim() : draft.body;
  if (!nextSubject) throw unprocessable("Subject cannot be empty.");
  if (!nextBody) throw unprocessable("Email body cannot be empty.");
  if (nextSubject.length > 200) throw unprocessable("Subject must be 200 characters or fewer.");
  if (nextBody.length > 10000) throw unprocessable("Email body must be 10,000 characters or fewer.");

  const contentChanged = nextSubject !== draft.subject || nextBody !== draft.body;
  if (!contentChanged) return draft;

  const wasApproved = draft.status === "APPROVED";
  const wasRejected = draft.status === "REJECTED";

  return prisma.$transaction(async (tx) => {
    const updated = await tx.emailDraft.update({
      where: { id: draft.id },
      data: {
        subject: nextSubject,
        body: nextBody,
        status: "DRAFT",
        approvedByUserId: null,
        approvedAt: null,
        rejectedAt: null,
        rejectionReason: null,
      },
    });

    let cancelled = 0;
    if (wasApproved) {
      cancelled = await cancelPendingRecipientsForDraft(tx, {
        organizationId: input.organizationId,
        draftId: draft.id,
        reason: "Approved email was edited and requires re-approval before sending.",
      });
      await tx.prospect.updateMany({ where: { id: draft.prospectId, status: "READY" }, data: { status: "RESEARCHED" } });
    }

    await logActivity(
      {
        organizationId: input.organizationId,
        userId: input.userId,
        prospectId: draft.prospectId,
        action: wasApproved ? "draft.reopened_for_review" : wasRejected ? "draft.revised" : "draft.edited",
        entityType: "EmailDraft",
        entityId: draft.id,
        description: wasApproved
          ? `Edited approved email for ${draft.prospect.companyName}; re-approval is required.`
          : `Edited email draft for ${draft.prospect.companyName}.`,
        metadata: { draftId: draft.id, version: draft.version, cancelledQueuedRecipients: cancelled },
        ipAddress: input.ipAddress,
      },
      tx,
    );

    return updated;
  });
}

/** Cancels pending campaign recipients for a draft that was regenerated. */
export async function cancelQueuedRecipientsForDraft(draftId: string, organizationId: string, reason: string) {
  const result = await prisma.campaignRecipient.updateMany({
    where: { organizationId, emailDraftId: draftId, status: "PENDING" },
    data: { status: "CANCELLED", failureReason: reason },
  });
  return result.count;
}
