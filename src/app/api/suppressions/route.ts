import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, getClientIp, jsonOk, readJson, requireApiUser } from "@/lib/api";
import { suppressionCreateSchema } from "@/lib/validations";
import { logActivity } from "@/lib/audit";
import { conflict } from "@/lib/errors";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const session = await requireApiUser(req);
    const organizationId = session.user.organizationId;
    const q = (req.nextUrl.searchParams.get("q") || "").trim().toLowerCase();
    const [suppressions, unsubscribes] = await Promise.all([
      prisma.suppressionList.findMany({
        where: {
          organizationId,
          ...(q ? { OR: [{ emailNormalized: { contains: q } }, { notes: { contains: q, mode: "insensitive" } }] } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 500,
        include: { createdBy: { select: { name: true } } },
      }),
      prisma.unsubscribeRecord.findMany({
        where: { organizationId, ...(q ? { emailNormalized: { contains: q } } : {}) },
        orderBy: { unsubscribedAt: "desc" },
        take: 500,
        include: { prospect: { select: { companyName: true } } },
      }),
    ]);
    return jsonOk({ suppressions, unsubscribes });
  } catch (error) {
    return apiError(error, req);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const organizationId = session.user.organizationId;
    const body = suppressionCreateSchema.parse(await readJson(req));

    const unsubscribe = await prisma.unsubscribeRecord.findUnique({
      where: { organizationId_emailNormalized: { organizationId, emailNormalized: body.email } },
    });
    if (unsubscribe) {
      throw conflict("This address has already unsubscribed and is permanently suppressed.");
    }

    const existing = await prisma.suppressionList.findUnique({
      where: { organizationId_emailNormalized: { organizationId, emailNormalized: body.email } },
    });
    if (existing) {
      throw conflict("This email address is already on the suppression list.");
    }

    const suppression = await prisma.$transaction(async (tx) => {
      const created = await tx.suppressionList.create({
        data: {
          organizationId,
          email: body.email,
          emailNormalized: body.email,
          reason: body.reason,
          notes: body.notes,
          createdByUserId: session.user.id,
        },
      });
      await tx.campaignRecipient.updateMany({
        where: {
          organizationId,
          email: { equals: body.email, mode: "insensitive" },
          status: "PENDING",
        },
        data: { status: "SKIPPED", failureReason: "Recipient was manually suppressed before this email was sent." },
      });
      await logActivity(
        {
          organizationId,
          userId: session.user.id,
          action: "suppression.created",
          entityType: "SuppressionList",
          entityId: created.id,
          description: `Added ${body.email} to the suppression list (${body.reason.toLowerCase()}).`,
          metadata: { email: body.email, reason: body.reason },
          ipAddress: getClientIp(req),
        },
        tx,
      );
      return created;
    });

    return jsonOk({ suppression }, { status: 201 });
  } catch (error) {
    return apiError(error, req);
  }
}
