import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, getClientIp, jsonOk, requireApiUser } from "@/lib/api";
import { conflict, notFound } from "@/lib/errors";
import { logActivity } from "@/lib/audit";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const organizationId = session.user.organizationId;
    const { id } = await context.params;
    const prospect = await prisma.prospect.findFirst({
      where: { id, organizationId },
      include: {
        drafts: { where: { isCurrent: true, status: "APPROVED" }, take: 1, select: { id: true } },
        research: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, status: true } },
      },
    });
    if (!prospect) throw notFound("Prospect not found.");
    if (prospect.status !== "ARCHIVED") throw conflict("Only archived prospects can be restored.");

    const email = prospect.emailNormalized;
    if (email) {
      const [suppression, unsubscribe] = await Promise.all([
        prisma.suppressionList.findUnique({ where: { organizationId_emailNormalized: { organizationId, emailNormalized: email } }, select: { id: true } }),
        prisma.unsubscribeRecord.findUnique({ where: { organizationId_emailNormalized: { organizationId, emailNormalized: email } }, select: { id: true } }),
      ]);
      if (unsubscribe) {
        throw conflict("This address has unsubscribed and cannot be restored for outreach.");
      }
      if (suppression) {
        throw conflict("This address is on the suppression list. Remove the manual suppression in Settings before restoring it.");
      }
    }

    const latestResearch = prospect.research[0];
    const nextStatus = prospect.drafts.length
      ? "READY"
      : latestResearch?.status === "COMPLETED"
        ? "RESEARCHED"
        : latestResearch?.status === "NEEDS_REVIEW"
          ? "NEEDS_REVIEW"
          : "NEW";
    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.prospect.update({ where: { id: prospect.id }, data: { status: nextStatus } });
      await logActivity(
        {
          organizationId,
          userId: session.user.id,
          prospectId: prospect.id,
          action: "prospect.restored",
          entityType: "Prospect",
          entityId: prospect.id,
          description: `Restored prospect ${prospect.companyName} as ${nextStatus.toLowerCase()}.`,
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
