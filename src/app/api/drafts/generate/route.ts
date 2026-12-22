import { after, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, jsonOk, readJson, requireApiUser } from "@/lib/api";
import { draftGenerateSchema } from "@/lib/validations";
import { enforceUserRateLimit } from "@/lib/rate-limit";
import { runDraftGeneration } from "@/lib/ai/draft";
import { enqueueJobs, processDueJobs } from "@/lib/queue/jobs";
import { notFound } from "@/lib/errors";
import { logger, describeError } from "@/lib/logger";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: NextRequest) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const organizationId = session.user.organizationId;
    const body = draftGenerateSchema.parse(await readJson(req));
    const prospectIds = Array.from(new Set(body.prospectIds));
    await enforceUserRateLimit(session.user.id, "drafts:generate", 40, 10 * 60);

    const prospects = await prisma.prospect.findMany({
      where: { organizationId, id: { in: prospectIds } },
      select: { id: true, companyName: true },
    });
    if (prospects.length !== prospectIds.length) {
      throw notFound("One or more selected prospects could not be found. Refresh the page and try again.");
    }

    if (prospectIds.length === 1) {
      const result = await runDraftGeneration({
        organizationId,
        prospectId: prospectIds[0],
        userId: session.user.id,
        style: body.style,
        trigger: "manual",
      });
      return jsonOk({ mode: "sync", draft: result }, { status: 201 });
    }

    const queued = await enqueueJobs(
      prospectIds.map((prospectId) => ({
        organizationId,
        type: "GENERATE_DRAFT" as const,
        payload: { prospectId, style: body.style },
        userId: session.user.id,
      })),
    );

    after(async () => {
      try {
        await processDueJobs({ limit: 5 });
      } catch (error) {
        logger.error("Inline draft queue kick failed", { error: describeError(error) });
      }
    });

    return jsonOk({ mode: "queued", queued }, { status: 202 });
  } catch (error) {
    return apiError(error, req);
  }
}
