import { type NextRequest } from "next/server";
import { apiError, getClientIp, jsonOk, requireApiUser } from "@/lib/api";
import { enforceUserRateLimit } from "@/lib/rate-limit";
import { runProspectResearch } from "@/lib/ai/research";
import { notFound } from "@/lib/errors";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const maxDuration = 120;

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const { id } = await context.params;
    const organizationId = session.user.organizationId;

    const prospect = await prisma.prospect.findFirst({ where: { id, organizationId }, select: { id: true } });
    if (!prospect) throw notFound("Prospect not found.");

    // Research calls the OpenAI API; keep a conservative per-user budget.
    await enforceUserRateLimit(session.user.id, "research", 20, 10 * 60);

    const result = await runProspectResearch({
      organizationId,
      prospectId: id,
      userId: session.user.id,
      trigger: "manual",
      ipAddress: getClientIp(req),
    });

    return jsonOk({ research: result });
  } catch (error) {
    return apiError(error, req);
  }
}
