import { NextResponse, type NextRequest } from "next/server";
import { Prisma, type EmailEventType, type EmailProvider } from "@prisma/client";
import { Webhook } from "svix";
import { prisma } from "@/lib/prisma";
import { getResendWebhookSecret } from "@/lib/env";
import { logger, describeError } from "@/lib/logger";
import { logActivity } from "@/lib/audit";

export const runtime = "nodejs";

interface ResendWebhookPayload {
  type?: string;
  created_at?: string;
  data?: {
    email_id?: string;
    to?: string[] | string;
    subject?: string;
    bounce?: { type?: string; subType?: string; message?: string };
    tags?: Array<{ name?: string; value?: string }> | Record<string, string>;
  };
}

function readTags(tags: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  if (!tags) return result;
  if (Array.isArray(tags)) {
    for (const tag of tags as Array<{ name?: unknown; value?: unknown }>) {
      if (tag && typeof tag.name === "string" && typeof tag.value === "string") result[tag.name] = tag.value;
    }
  } else if (typeof tags === "object") {
    for (const [key, value] of Object.entries(tags as Record<string, unknown>)) {
      if (typeof value === "string") result[key] = value;
    }
  }
  return result;
}

const EVENT_TYPES: Record<string, EmailEventType> = {
  "email.sent": "SENT",
  "email.delivered": "DELIVERED",
  "email.bounced": "BOUNCED",
  "email.complained": "COMPLAINED",
  "email.failed": "FAILED",
};

function ok(body: Record<string, unknown>) {
  return NextResponse.json({ received: true, ...body });
}

export async function POST(req: NextRequest) {
  const secret = getResendWebhookSecret();
  if (!secret) {
    logger.error("Resend webhook received but RESEND_WEBHOOK_SECRET is not configured");
    return NextResponse.json(
      { error: { code: "WEBHOOK_NOT_CONFIGURED", message: "Webhook verification is not configured." } },
      { status: 503 },
    );
  }

  const payloadText = await req.text();
  const headers = {
    "svix-id": req.headers.get("svix-id") || "",
    "svix-timestamp": req.headers.get("svix-timestamp") || "",
    "svix-signature": req.headers.get("svix-signature") || "",
  };
  if (!headers["svix-id"] || !headers["svix-timestamp"] || !headers["svix-signature"]) {
    return NextResponse.json({ error: { code: "INVALID_SIGNATURE", message: "Missing webhook signature headers." } }, { status: 400 });
  }

  let event: ResendWebhookPayload;
  try {
    const verified = new Webhook(secret).verify(payloadText, headers);
    event = (typeof verified === "string" ? JSON.parse(verified) : verified) as ResendWebhookPayload;
  } catch (error) {
    logger.warn("Resend webhook signature verification failed", { error: describeError(error) });
    return NextResponse.json({ error: { code: "INVALID_SIGNATURE", message: "Webhook signature verification failed." } }, { status: 400 });
  }

  const eventType = typeof event.type === "string" ? event.type : "";
  const mappedType = EVENT_TYPES[eventType];
  if (!mappedType) {
    // Open/click tracking is deliberately not used or advertised by PartnerPulse.
    return ok({ ignored: true, reason: "unhandled_event", type: eventType || "unknown" });
  }

  const data = event.data ?? {};
  const emailId = typeof data.email_id === "string" ? data.email_id : "";
  const tags = readTags(data.tags);
  const eventKey = `resend:${headers["svix-id"]}`;

  try {
    const existing = await prisma.emailEvent.findUnique({ where: { eventKey }, select: { id: true } });
    if (existing) return ok({ duplicate: true });

    let recipient =
      (emailId
        ? await prisma.campaignRecipient.findFirst({
            where: { providerMessageId: emailId },
            select: {
              id: true,
              organizationId: true,
              prospectId: true,
              campaignId: true,
              email: true,
              emailDraftId: true,
              status: true,
              sentAt: true,
              deliveredAt: true,
              bouncedAt: true,
              repliedAt: true,
              campaign: { select: { emailAccountId: true } },
            },
          })
        : null) ?? null;

    if (!recipient && tags.recipient_id) {
      recipient = await prisma.campaignRecipient.findUnique({
        where: { id: tags.recipient_id },
        select: {
          id: true,
          organizationId: true,
          prospectId: true,
          campaignId: true,
          email: true,
          emailDraftId: true,
          status: true,
          sentAt: true,
          deliveredAt: true,
          bouncedAt: true,
          repliedAt: true,
          campaign: { select: { emailAccountId: true } },
        },
      });
    }

    if (!recipient) {
      logger.warn("Resend webhook for unknown recipient", { eventKey, eventType, emailId });
      return ok({ ignored: true, reason: "recipient_not_found" });
    }

    const occurredAt = (() => {
      const parsed = event.created_at ? new Date(event.created_at) : new Date();
      return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
    })();
    const now = new Date();
    const provider: EmailProvider = "RESEND";

    const processed = await prisma.$transaction(async (tx) => {
      try {
        await tx.emailEvent.create({
          data: {
            organizationId: recipient.organizationId,
            prospectId: recipient.prospectId,
            campaignId: recipient.campaignId,
            campaignRecipientId: recipient.id,
            emailAccountId: recipient.campaign.emailAccountId,
            type: mappedType,
            provider,
            eventKey,
            providerEventId: emailId || null,
            occurredAt,
            metadata: {
              resendEventType: eventType,
              emailId,
              bounce: data.bounce ?? null,
              to: data.to ?? null,
            } as Prisma.InputJsonValue,
          },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return "duplicate" as const;
        throw error;
      }

      const normalizedEmail = recipient.email.trim().toLowerCase();

      if (mappedType === "DELIVERED") {
        await tx.campaignRecipient.updateMany({
          where: { id: recipient.id, status: "SENT" },
          data: { status: "DELIVERED" },
        });
        await tx.campaignRecipient.updateMany({
          where: { id: recipient.id, deliveredAt: null },
          data: { deliveredAt: now },
        });
        return "processed" as const;
      }

      if (mappedType === "SENT") {
        return "processed" as const;
      }

      if (mappedType === "BOUNCED") {
        const rawType = String(data.bounce?.type || "").toLowerCase();
        const subType = String(data.bounce?.subType || "").toLowerCase();
        const isSoft = rawType === "soft" || rawType === "transient" || subType.includes("soft") || subType.includes("transient");
        if (isSoft) return "processed" as const;

        const detail = (data.bounce?.message || "Hard bounce reported by Resend").toString().slice(0, 1000);
        await tx.campaignRecipient.updateMany({
          where: { id: recipient.id, status: { in: ["SENT", "DELIVERED"] } },
          data: { status: "BOUNCED", bouncedAt: now, failureReason: detail },
        });
        await tx.campaignRecipient.updateMany({
          where: { id: recipient.id, bouncedAt: null },
          data: { bouncedAt: now },
        });
        await tx.suppressionList.upsert({
          where: { organizationId_emailNormalized: { organizationId: recipient.organizationId, emailNormalized: normalizedEmail } },
          create: {
            organizationId: recipient.organizationId,
            email: recipient.email,
            emailNormalized: normalizedEmail,
            reason: "HARD_BOUNCE",
            notes: "Added automatically from a Resend hard bounce webhook.",
          },
          update: {},
        });
        await tx.prospect.updateMany({
          where: { id: recipient.prospectId, status: { notIn: ["UNSUBSCRIBED", "ARCHIVED"] } },
          data: { status: "BOUNCED" },
        });
        await logActivity(
          {
            organizationId: recipient.organizationId,
            prospectId: recipient.prospectId,
            campaignId: recipient.campaignId,
            action: "bounce.detected",
            entityType: "CampaignRecipient",
            entityId: recipient.id,
            description: `Hard bounce recorded for ${recipient.email}; address suppressed.`,
            metadata: { provider, emailId, detail },
          },
          tx,
        );
        return "processed" as const;
      }

      if (mappedType === "COMPLAINED") {
        await tx.suppressionList.upsert({
          where: { organizationId_emailNormalized: { organizationId: recipient.organizationId, emailNormalized: normalizedEmail } },
          create: {
            organizationId: recipient.organizationId,
            email: recipient.email,
            emailNormalized: normalizedEmail,
            reason: "COMPLAINT",
            notes: "Added automatically from a Resend spam complaint webhook.",
          },
          update: { reason: "COMPLAINT" },
        });
        await tx.unsubscribeRecord.upsert({
          where: { organizationId_emailNormalized: { organizationId: recipient.organizationId, emailNormalized: normalizedEmail } },
          create: {
            organizationId: recipient.organizationId,
            prospectId: recipient.prospectId,
            campaignRecipientId: recipient.id,
            email: recipient.email,
            emailNormalized: normalizedEmail,
            source: "COMPLAINT",
            reason: "Spam complaint reported by the mailbox provider.",
          },
          update: {},
        });
        if (recipient.status !== "UNSUBSCRIBED") {
          await tx.campaignRecipient.update({ where: { id: recipient.id }, data: { status: "UNSUBSCRIBED" } });
        }
        await tx.campaignRecipient.updateMany({
          where: {
            organizationId: recipient.organizationId,
            email: { equals: recipient.email, mode: "insensitive" },
            status: "PENDING",
            id: { not: recipient.id },
          },
          data: { status: "SKIPPED", failureReason: "Recipient complained or unsubscribed before this email was sent." },
        });
        await tx.prospect.updateMany({
          where: { id: recipient.prospectId, status: { not: "ARCHIVED" } },
          data: { status: "UNSUBSCRIBED" },
        });
        await logActivity(
          {
            organizationId: recipient.organizationId,
            prospectId: recipient.prospectId,
            campaignId: recipient.campaignId,
            action: "recipient.complained",
            entityType: "CampaignRecipient",
            entityId: recipient.id,
            description: `${recipient.email} filed a spam complaint; address suppressed and unsubscribed.`,
            metadata: { provider, emailId },
          },
          tx,
        );
        return "processed" as const;
      }

      if (mappedType === "FAILED") {
        await tx.campaignRecipient.updateMany({
          where: { id: recipient.id, status: { in: ["SENT", "DELIVERED", "PENDING", "SENDING"] } },
          data: { status: "FAILED", failureReason: "Resend reported a delivery failure via webhook." },
        });
        return "processed" as const;
      }

      return "processed" as const;
    });

    if (processed === "duplicate") return ok({ duplicate: true });
    return ok({ processed: true, recipientId: recipient.id, type: mappedType });
  } catch (error) {
    logger.error("Resend webhook processing failed", { eventKey, eventType, error: describeError(error) });
    // Returning 500 lets Resend retry; processing is idempotent through eventKey.
    return NextResponse.json({ error: { code: "WEBHOOK_FAILED", message: "Could not process webhook." } }, { status: 500 });
  }
}
