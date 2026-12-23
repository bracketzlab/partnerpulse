import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, getClientIp, jsonOk, readJson, requireApiUser } from "@/lib/api";
import { settingsUpdateSchema } from "@/lib/validations";
import { conflict, forbidden } from "@/lib/errors";
import { logActivity } from "@/lib/audit";
import { getAiProvider } from "@/lib/env";
import { isGmailConfigured } from "@/lib/email/gmail";
import { getJobQueueSnapshot } from "@/lib/queue/jobs";
import { isAdminRole } from "@/lib/roles";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const session = await requireApiUser(req);
    const organizationId = session.user.organizationId;
    const [organization, suppressionCount, unsubscribeCount, queue] = await Promise.all([
      prisma.organization.findUnique({ where: { id: organizationId } }),
      prisma.suppressionList.count({ where: { organizationId } }),
      prisma.unsubscribeRecord.count({ where: { organizationId } }),
      getJobQueueSnapshot(organizationId),
    ]);
    return jsonOk({
      profile: { name: session.user.name, title: session.user.title, email: session.user.email, role: session.user.role },
      organization,
      metrics: { suppressionCount, unsubscribeCount, queue },
      capabilities: {
        gmailOAuth: isGmailConfigured(),
        resendWebhook: Boolean(process.env.RESEND_WEBHOOK_SECRET),
        aiProvider: getAiProvider(),
        aiModel: organization?.aiModel || process.env.OPENAI_MODEL || "gpt-4.1-mini",
        openAiConfigured: Boolean(process.env.OPENAI_API_KEY),
        workerCronConfigured: Boolean(process.env.CRON_SECRET),
      },
    });
  } catch (error) {
    return apiError(error, req);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const organizationId = session.user.organizationId;
    const body = settingsUpdateSchema.parse(await readJson(req));

    if (body.organization && !isAdminRole(session.user.role)) {
      throw forbidden("Only an administrator can change organization and compliance settings.");
    }

    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: session.user.id },
        data: { name: body.profile.name, title: body.profile.title },
        select: { id: true, name: true, title: true, email: true, role: true },
      });

      let organization = null;
      if (body.organization) {
        const org = body.organization;
        organization = await tx.organization.update({
          where: { id: organizationId },
          data: {
            name: org.orgName,
            senderCompanyName: org.senderCompanyName,
            complianceAddress: org.complianceAddress,
            supportEmail: org.supportEmail,
            website: org.website,
            defaultStyle: org.defaultStyle,
            timezone: org.timezone,
            calendarLink: org.calendarLink,
          },
        });
      }

      await logActivity(
        {
          organizationId,
          userId: session.user.id,
          action: "settings.updated",
          entityType: "Organization",
          entityId: organizationId,
          description: organization
            ? `Updated profile and sender/compliance settings for ${organization.name}.`
            : "Updated personal profile settings.",
          metadata: {
            profileUpdated: true,
            organizationUpdated: Boolean(organization),
            complianceAddressConfigured: organization ? true : undefined,
          },
          ipAddress: getClientIp(req),
        },
        tx,
      );
      return { user, organization };
    });

    return jsonOk(updated);
  } catch (error) {
    return apiError(error, req);
  }
}
