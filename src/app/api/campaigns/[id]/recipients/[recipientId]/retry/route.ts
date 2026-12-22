import { after, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, getClientIp, jsonOk, requireApiUser } from "@/lib/api";
import { conflict, notFound } from "@/lib/errors";
import { logActivity } from "@/lib/audit";
import { processCampaigns } from "@/lib/campaigns/processor";
import { logger, describeError } from "@/lib/logger";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string; recipientId: string }> };

const UNKNOWN_OUTCOME_PATTERN = /not retried automatically|avoid a duplicate email|verify in gmail before retrying/i;

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const organizationId = session.user.organizationId;
    const { id, recipientId } = await context.params;

    const recipient = await prisma.campaignRecipient.findFirst({
      where: { id: recipientId, campaignId: id, organizationId },
      include: {
        campaign: {
          include: {
            emailAccount: { select: { id: true, email: true, status: true } },
            organization: { select: { complianceAddress: true } },
          },
        },
        emailDraft: { select: { status: true, isCurrent: true } },
        prospect: { select: { status: true, emailNormalized: true } },
      },
    });
    if (!recipient) throw notFound("Campaign recipient not found.");
    if (recipient.status !== "FAILED") {
      throw conflict("Only failed recipients can be retried manually.");
    }
    if (UNKNOWN_OUTCOME_PATTERN.test(recipient.failureReason || "")) {
      throw conflict(
        "This send had an uncertain outcome. To avoid sending a duplicate email, verify in the sender mailbox (and with the provider) whether it was delivered before creating a new approved email and campaign.",
      );
    }
    if (recipient.campaign.emailAccount.status !== "CONNECTED") {
      throw conflict("Reconnect the sender account before retrying failed emails.");
    }
    if (!recipient.emailDraft.isCurrent || recipient.emailDraft.status !== "APPROVED") {
      throw conflict("The source email is no longer the approved current version. Re-approve the email and add it to a new campaign.");
    }
    if (!["ACTIVE", "PAUSED", "COMPLETED"].includes(recipient.campaign.status)) {
      throw conflict(`Campaigns marked ${recipient.campaign.status.toLowerCase()} cannot send retries.`);
    }
    if (["UNSUBSCRIBED", "BOUNCED", "ARCHIVED"].includes(recipient.prospect.status)) {
      throw conflict("This prospect has unsubscribed, bounced or been archived and cannot be contacted.");
    }
    const normalized = recipient.prospect.emailNormalized;
    if (normalized) {
      const [suppression, unsubscribe] = await Promise.all([
        prisma.suppressionList.findUnique({ where: { organizationId_emailNormalized: { organizationId, emailNormalized: normalized } }, select: { id: true } }),
        prisma.unsubscribeRecord.findUnique({ where: { organizationId_emailNormalized: { organizationId, emailNormalized: normalized } }, select: { id: true } }),
      ]);
      if (suppression || unsubscribe) {
        throw conflict("This recipient is on the suppression or unsubscribe list and cannot be contacted.");
      }
    }

    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.campaignRecipient.update({
        where: { id: recipient.id },
        data: { status: "PENDING", scheduledAt: now, retryCount: 0, failureReason: null, lastAttemptAt: null },
      });
      await tx.campaign.update({
        where: { id: recipient.campaignId },
        data: {
          status: "ACTIVE",
          nextSendAt: now,
          pausedAt: null,
          completedAt: null,
          lastError: null,
        },
      });
      await logActivity(
        {
          organizationId,
          userId: session.user.id,
          prospectId: recipient.prospectId,
          campaignId: recipient.campaignId,
          action: "email.retry_queued",
          entityType: "CampaignRecipient",
          entityId: recipient.id,
          description: `Queued a manual retry for ${recipient.email}.`,
          metadata: { previousFailure: (recipient.failureReason || "").slice(0, 500) },
          ipAddress: getClientIp(req),
        },
        tx,
      );
    });

    after(async () => {
      try {
        await processCampaigns({ maxRecipientsPerTick: 10 });
      } catch (error) {
        logger.error("Inline campaign retry kick failed", { campaignId: id, error: describeError(error) });
      }
    });

    return jsonOk({ ok: true, message: "Retry queued." });
  } catch (error) {
    return apiError(error, req);
  }
}
