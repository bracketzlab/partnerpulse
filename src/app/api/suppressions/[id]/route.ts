import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, getClientIp, jsonOk, requireApiUser } from "@/lib/api";
import { conflict, notFound } from "@/lib/errors";
import { logActivity } from "@/lib/audit";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(req: NextRequest, context: RouteContext) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const organizationId = session.user.organizationId;
    const { id } = await context.params;

    const suppression = await prisma.suppressionList.findFirst({ where: { id, organizationId } });
    if (!suppression) throw notFound("Suppression entry not found.");

    const unsubscribe = await prisma.unsubscribeRecord.findUnique({
      where: { organizationId_emailNormalized: { organizationId, emailNormalized: suppression.emailNormalized } },
      select: { id: true },
    });
    if (unsubscribe) {
      throw conflict(
        "This address unsubscribed itself. Unsubscribe records are permanent and cannot be removed from the suppression list.",
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.suppressionList.delete({ where: { id: suppression.id } });
      await logActivity(
        {
          organizationId,
          userId: session.user.id,
          action: "suppression.removed",
          entityType: "SuppressionList",
          entityId: suppression.id,
          description: `Removed ${suppression.email} from the suppression list.`,
          metadata: { email: suppression.email, reason: suppression.reason },
          ipAddress: getClientIp(req),
        },
        tx,
      );
    });

    return jsonOk({ ok: true });
  } catch (error) {
    return apiError(error, req);
  }
}
