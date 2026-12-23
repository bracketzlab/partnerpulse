import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, getClientIp, jsonOk, readJson, requireApiUser } from "@/lib/api";
import { prospectUpdateSchema } from "@/lib/validations";
import { normalizeWebsite, normalizeEmail, extractRawEmail } from "@/lib/import/process";
import { conflict, forbidden, notFound } from "@/lib/errors";
import { logActivity } from "@/lib/audit";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const session = await requireApiUser(req);
    const { id } = await context.params;
    const prospect = await prisma.prospect.findFirst({
      where: { id, organizationId: session.user.organizationId },
      include: {
        research: { orderBy: { createdAt: "desc" }, take: 5 },
        drafts: { orderBy: { version: "desc" }, take: 10 },
      },
    });
    if (!prospect) throw notFound("Prospect not found.");
    return jsonOk({ prospect });
  } catch (error) {
    return apiError(error, req);
  }
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const organizationId = session.user.organizationId;
    const { id } = await context.params;
    const existing = await prisma.prospect.findFirst({ where: { id, organizationId } });
    if (!existing) throw notFound("Prospect not found.");
    if (existing.createdByUserId !== session.user.id) {
      throw forbidden("Only the user who created this prospect can edit it.");
    }

    const body = prospectUpdateSchema.parse(await readJson(req));
    const data: Record<string, unknown> = {};

    if (body.companyName !== undefined) data.companyName = body.companyName;
    for (const key of [
      "contactName",
      "decisionMakerRole",
      "linkedinUrl",
      "country",
      "industry",
      "companySize",
      "opportunity",
      "businessEvidence",
      "researchSource",
      "notes",
      "priority",
    ] as const) {
      if (body[key] !== undefined) data[key] = body[key];
    }
    if (body.website !== undefined) data.website = normalizeWebsite(body.website);

    if (body.email !== undefined) {
      const rawEmail = extractRawEmail(body.email);
      const emailNormalized = normalizeEmail(body.email);
      if (rawEmail && !emailNormalized) {
        return NextResponse.json(
          { error: { code: "VALIDATION_ERROR", message: "Enter a valid email address." } },
          { status: 422 },
        );
      }
      if (emailNormalized && emailNormalized !== existing.emailNormalized) {
        const duplicate = await prisma.prospect.findFirst({
          where: { organizationId, emailNormalized, id: { not: id } },
          select: { id: true, companyName: true },
        });
        if (duplicate) {
          throw conflict(`Another prospect already uses this email (${duplicate.companyName}).`);
        }
      }
      data.email = rawEmail;
      data.emailNormalized = emailNormalized;
    }

    const prospect = await prisma.prospect.update({ where: { id }, data });
    await logActivity({
      organizationId,
      userId: session.user.id,
      prospectId: id,
      action: "prospect.updated",
      entityType: "Prospect",
      entityId: id,
      description: `Updated details for ${prospect.companyName}.`,
      metadata: { fields: Object.keys(body) },
      ipAddress: getClientIp(req),
    });
    return jsonOk({ prospect });
  } catch (error) {
    return apiError(error, req);
  }
}

/**
 * Archives a prospect instead of deleting it so campaign history, events and
 * unsubscribe records remain intact. Pending campaign recipients are skipped.
 */
export async function DELETE(req: NextRequest, context: RouteContext) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const organizationId = session.user.organizationId;
    const { id } = await context.params;
    const prospect = await prisma.prospect.findFirst({
      where: { id, organizationId },
      select: { id: true, companyName: true, status: true },
    });
    if (!prospect) throw notFound("Prospect not found.");
    if (prospect.status === "UNSUBSCRIBED" || prospect.status === "BOUNCED") {
      throw conflict(
        `This prospect is marked ${prospect.status.toLowerCase()} and cannot be archived as a new state. It is already excluded from outreach.`,
      );
    }
    if (prospect.status === "ARCHIVED") {
      return jsonOk({ prospect, alreadyArchived: true });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.prospect.update({ where: { id: prospect.id }, data: { status: "ARCHIVED" } });
      const skipped = await tx.campaignRecipient.updateMany({
        where: { organizationId, prospectId: prospect.id, status: "PENDING" },
        data: { status: "SKIPPED", failureReason: "Prospect was archived before this email was sent." },
      });
      await logActivity(
        {
          organizationId,
          userId: session.user.id,
          prospectId: prospect.id,
          action: "prospect.archived",
          entityType: "Prospect",
          entityId: prospect.id,
          description: `Archived prospect ${prospect.companyName}${skipped.count ? ` and skipped ${skipped.count} queued email${skipped.count === 1 ? "" : "s"}` : ""}.`,
          metadata: { previousStatus: prospect.status, skippedRecipients: skipped.count },
          ipAddress: getClientIp(req),
        },
        tx,
      );
      return result;
    });

    return jsonOk({ prospect: updated });
  } catch (error) {
    return apiError(error, req);
  }
}
