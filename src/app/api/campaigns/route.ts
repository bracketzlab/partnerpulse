import type { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { apiError, getClientIp, jsonOk, readJson, requireApiUser } from "@/lib/api";
import { campaignCreateSchema } from "@/lib/validations";
import { conflict, notFound } from "@/lib/errors";
import { validateCampaignLimits } from "@/lib/email/accounts";
import { findIneligibleForCampaign } from "@/lib/campaigns/eligibility";
import { listCampaigns } from "@/lib/campaigns/query";
import { logActivity } from "@/lib/audit";
import { enforceRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const session = await requireApiUser(req);
    const campaigns = await listCampaigns(session.user.organizationId);
    return jsonOk({ campaigns });
  } catch (error) {
    return apiError(error, req);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const organizationId = session.user.organizationId;
    const body = campaignCreateSchema.parse(await readJson(req));
    await enforceRateLimit(`user:${session.user.id}:campaigns:create`, 30, 10 * 60);

    const account = await prisma.emailAccount.findFirst({
      where: { id: body.emailAccountId, organizationId },
    });
    if (!account) throw notFound("The selected sender account could not be found.");
    if (account.status !== "CONNECTED") {
      throw conflict(`Sender account ${account.email} needs to be reconnected before it can be used for a campaign.`);
    }

    const limits = validateCampaignLimits(account, {
      dailyLimit: body.dailyLimit,
      hourlyLimit: body.hourlyLimit,
      minIntervalSeconds: body.minIntervalSeconds,
    });

    const prospectIds = Array.from(new Set(body.prospectIds));
    const eligibility = await findIneligibleForCampaign({ organizationId, prospectIds });
    if (eligibility.missingIds.length) {
      throw notFound("One or more selected prospects could not be found. Refresh and try again.");
    }
    if (eligibility.ineligible.length) {
      throw conflict(
        `${eligibility.ineligible.length} selected prospect${eligibility.ineligible.length === 1 ? " is" : "s are"} not eligible for this campaign. ${eligibility.ineligible[0].companyName}: ${eligibility.ineligible[0].reason}`,
        { ineligible: eligibility.ineligible },
      );
    }

    const campaign = await prisma.$transaction(async (tx) => {
      const created = await tx.campaign.create({
        data: {
          organizationId,
          name: body.name,
          description: body.description,
          status: "DRAFT",
          emailAccountId: account.id,
          createdByUserId: session.user.id,
          dailyLimit: limits.dailyLimit,
          hourlyLimit: limits.hourlyLimit,
          minIntervalSeconds: limits.minIntervalSeconds,
        },
      });

      const recipientRows = eligibility.prospects.map((prospect) => {
        const draft = prospect.drafts[0];
        return {
          organizationId,
          campaignId: created.id,
          prospectId: prospect.id,
          emailDraftId: draft.id,
          email: prospect.email as string,
          subject: draft.subject,
          body: draft.body,
          idempotencyKey: `pp_${randomUUID()}`,
        };
      });
      await tx.campaignRecipient.createMany({ data: recipientRows });

      await logActivity(
        {
          organizationId,
          userId: session.user.id,
          campaignId: created.id,
          action: "campaign.created",
          entityType: "Campaign",
          entityId: created.id,
          description: `Created draft campaign “${created.name}” with ${recipientRows.length} approved email${recipientRows.length === 1 ? "" : "s"}.`,
          metadata: {
            emailAccountId: account.id,
            recipientCount: recipientRows.length,
            dailyLimit: limits.dailyLimit,
            hourlyLimit: limits.hourlyLimit,
            minIntervalSeconds: limits.minIntervalSeconds,
          },
          ipAddress: getClientIp(req),
        },
        tx,
      );
      return created;
    });

    return jsonOk({ campaign }, { status: 201 });
  } catch (error) {
    return apiError(error, req);
  }
}
