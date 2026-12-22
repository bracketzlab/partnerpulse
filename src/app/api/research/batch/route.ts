import { after, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, jsonOk, readJson, requireApiUser } from "@/lib/api";
import { researchBatchSchema } from "@/lib/validations";
import { enforceUserRateLimit } from "@/lib/rate-limit";
import { enqueueJobs, processDueJobs } from "@/lib/queue/jobs";
import { notFound } from "@/lib/errors";
import { logger, describeError } from "@/lib/logger";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const organizationId = session.user.organizationId;
    const body = researchBatchSchema.parse(await readJson(req));
    const prospectIds = Array.from(new Set(body.prospectIds));

    await enforceUserRateLimit(session.user.id, "research:batch", 10, 10 * 60);

    const prospects = await prisma.prospect.findMany({
      where: { organizationId, id: { in: prospectIds } },
      select: { id: true, status: true },
    });
    if (prospects.length !== prospectIds.length) {
      throw notFound("One or more selected prospects could not be found. Refresh the page and try again.");
    }
    const eligible = prospects.filter(
      (prospect) => !["UNSUBSCRIBED", "BOUNCED", "ARCHIVED"].includes(prospect.status),
    );
    if (!eligible.length) {
      return jsonOk({ queued: 0, message: "None of the selected prospects are eligible for research." });
    }

    const queued = await enqueueJobs(
      eligible.map((prospect) => ({
        organizationId,
        type: "RESEARCH_PROSPECT" as const,
        payload: { prospectId: prospect.id },
        userId: session.user.id,
      })),
    );

    // Kick the queue immediately after the response; the standalone worker picks up
    // anything that does not finish inside the serverless request window.
    after(async () => {
      try {
        await processDueJobs({ limit: 5 });
      } catch (error) {
        logger.error("Inline research queue kick failed", { error: describeError(error) });
      }
    });

    return jsonOk({ queued, mode: "queued" }, { status: 202 });
  } catch (error) {
    return apiError(error, req);
  }
}
