import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, getClientIp, jsonOk, readJson, requireApiUser } from "@/lib/api";
import { markReplySchema } from "@/lib/validations";
import { conflict, notFound } from "@/lib/errors";
import { logActivity } from "@/lib/audit";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string; recipientId: string }> };

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const organizationId = session.user.organizationId;
    const { id, recipientId } = await context.params;
    const body = markReplySchema.parse(await readJson(req));

    const recipient = await prisma.campaignRecipient.findFirst({
      where: { id: recipientId, campaignId: id, organizationId },
      include: {
        campaign: {
          select: {
            emailAccountId: true,
            emailAccount: { select: { provider: true } },
          },
        },
      },
    });
    if (!recipient) throw notFound("Campaign recipient not found.");
    if (!recipient.sentAt) {
      throw conflict("Only recipients who have been sent an email can be marked as replied.");
    }
    if (!["SENT", "DELIVERED", "REPLIED"].includes(recipient.status)) {
      throw conflict(`A recipient marked ${recipient.status.toLowerCase()} cannot be logged as a reply.`);
    }

    const now = new Date();
    const firstReply = recipient.repliedAt === null;
    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.campaignRecipient.update({
        where: { id: recipient.id },
        data: {
          status: "REPLIED",
          repliedAt: recipient.repliedAt ?? now,
          replySentiment: body.sentiment,
          replyExcerpt: body.excerpt ?? recipient.replyExcerpt,
        },
      });
      if (firstReply) {
        await tx.emailEvent.upsert({
          where: { eventKey: `manual-reply:${recipient.id}` },
          create: {
            organizationId,
            prospectId: recipient.prospectId,
            campaignId: recipient.campaignId,
            campaignRecipientId: recipient.id,
            emailAccountId: recipient.campaign.emailAccountId,
            type: "REPLIED",
            provider: recipient.campaign.emailAccount.provider,
            eventKey: `manual-reply:${recipient.id}`,
            occurredAt: now,
            metadata: { source: "manual", sentiment: body.sentiment, excerpt: body.excerpt ?? null },
          },
          update: { metadata: { source: "manual", sentiment: body.sentiment, excerpt: body.excerpt ?? null } },
        });
      }
      await tx.prospect.updateMany({
        where: { id: recipient.prospectId, status: { notIn: ["UNSUBSCRIBED", "ARCHIVED"] } },
        data: { status: "REPLIED" },
      });
      await logActivity(
        {
          organizationId,
          userId: session.user.id,
          prospectId: recipient.prospectId,
          campaignId: recipient.campaignId,
          action: "reply.logged",
          entityType: "CampaignRecipient",
          entityId: recipient.id,
          description: `Logged a ${body.sentiment.toLowerCase()} reply from ${recipient.email}.`,
          metadata: { sentiment: body.sentiment, firstReply },
          ipAddress: getClientIp(req),
        },
        tx,
      );
      return result;
    });

    return jsonOk({ recipient: updated });
  } catch (error) {
    return apiError(error, req);
  }
}
