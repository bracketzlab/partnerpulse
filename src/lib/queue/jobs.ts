import "server-only";
import { Prisma, type BackgroundJob, type EmailStyle, type JobType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logger, describeError } from "@/lib/logger";
import { getWorkerId } from "@/lib/env";
import { isAppError } from "@/lib/errors";
import { runProspectResearch } from "@/lib/ai/research";
import { runDraftGeneration } from "@/lib/ai/draft";

const STALE_JOB_MS = 15 * 60 * 1000;

const PERMANENT_JOB_ERROR_CODES = new Set([
  "CONFIGURATION_ERROR",
  "SERVICE_UNAVAILABLE",
  "BAD_REQUEST",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "UNPROCESSABLE_ENTITY",
]);

export interface EnqueueJobInput {
  organizationId: string;
  type: JobType;
  payload: Record<string, unknown>;
  userId?: string | null;
  maxAttempts?: number;
  runAt?: Date;
}

export async function enqueueJob(input: EnqueueJobInput) {
  return prisma.backgroundJob.create({
    data: {
      organizationId: input.organizationId,
      type: input.type,
      payload: input.payload as Prisma.InputJsonValue,
      createdByUserId: input.userId ?? null,
      maxAttempts: input.maxAttempts ?? 3,
      runAt: input.runAt ?? new Date(),
    },
  });
}

export async function enqueueJobs(inputs: EnqueueJobInput[]) {
  if (!inputs.length) return 0;
  const now = new Date();
  const result = await prisma.backgroundJob.createMany({
    data: inputs.map((input) => ({
      organizationId: input.organizationId,
      type: input.type,
      payload: input.payload as Prisma.InputJsonValue,
      createdByUserId: input.userId ?? null,
      maxAttempts: input.maxAttempts ?? 3,
      runAt: input.runAt ?? now,
    })),
  });
  return result.count;
}

type ClaimedJob = BackgroundJob;

async function runClaimedJob(job: ClaimedJob): Promise<Prisma.InputJsonValue> {
  const payload = (job.payload ?? {}) as Record<string, unknown>;
  const prospectId = typeof payload.prospectId === "string" ? payload.prospectId : "";
  if (!prospectId) throw new Error("Job payload is missing prospectId.");

  if (job.type === "RESEARCH_PROSPECT") {
    const result = await runProspectResearch({
      organizationId: job.organizationId,
      prospectId,
      userId: job.createdByUserId,
      trigger: "queue",
    });
    return result as unknown as Prisma.InputJsonValue;
  }

  if (job.type === "GENERATE_DRAFT") {
    if (!job.createdByUserId) throw new Error("Draft generation job is missing its user.");
    const style =
      payload.style === "PROFESSIONAL_DIRECT" ||
      payload.style === "CONSULTATIVE" ||
      payload.style === "SHORT_CONVERSATIONAL"
        ? (payload.style as EmailStyle)
        : undefined;
    const result = await runDraftGeneration({
      organizationId: job.organizationId,
      prospectId,
      userId: job.createdByUserId,
      style,
      trigger: "queue",
    });
    return result as unknown as Prisma.InputJsonValue;
  }

  throw new Error(`Unsupported job type: ${String(job.type)}`);
}

function nextBackoffMs(attempt: number): number {
  // 15s, 60s, 240s, 960s (capped at 15 minutes)
  return Math.min(15 * 60_000, 15_000 * Math.pow(4, Math.max(0, attempt - 1)));
}

/**
 * Claims and processes up to `limit` due background jobs. Safe to run from both
 * the standalone worker and the /api/worker/tick cron endpoint.
 */
export async function processDueJobs(options: { limit?: number; workerId?: string } = {}): Promise<{
  processed: number;
  completed: number;
  failed: number;
  retried: number;
}> {
  const limit = options.limit ?? 5;
  const workerId = options.workerId ?? getWorkerId();
  const summary = { processed: 0, completed: 0, failed: 0, retried: 0 };

  for (let i = 0; i < limit; i += 1) {
    const now = new Date();
    const staleBefore = new Date(now.getTime() - STALE_JOB_MS);
    const candidate = await prisma.backgroundJob.findFirst({
      where: {
        OR: [
          { status: "PENDING", runAt: { lte: now } },
          { status: "PROCESSING", lockedAt: { lt: staleBefore } },
        ],
      },
      orderBy: [{ runAt: "asc" }, { createdAt: "asc" }],
      select: { id: true },
    });
    if (!candidate) break;

    const claim = await prisma.backgroundJob.updateMany({
      where: {
        id: candidate.id,
        OR: [
          { status: "PENDING", runAt: { lte: now } },
          { status: "PROCESSING", lockedAt: { lt: staleBefore } },
        ],
      },
      data: {
        status: "PROCESSING",
        lockedAt: now,
        lockedBy: workerId,
        attempts: { increment: 1 },
      },
    });
    if (claim.count !== 1) continue;

    const job = await prisma.backgroundJob.findUnique({ where: { id: candidate.id } });
    if (!job) continue;
    summary.processed += 1;

    try {
      const result = await runClaimedJob(job);
      await prisma.backgroundJob.update({
        where: { id: job.id },
        data: {
          status: "COMPLETED",
          result,
          completedAt: new Date(),
          lockedAt: null,
          lockedBy: null,
          lastError: null,
        },
      });
      summary.completed += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Job failed";
      const permanent = (isAppError(error) && PERMANENT_JOB_ERROR_CODES.has(error.code)) || job.attempts >= job.maxAttempts;
      logger.error("Background job failed", {
        jobId: job.id,
        type: job.type,
        attempt: job.attempts,
        permanent,
        error: describeError(error),
      });

      if (permanent) {
        await prisma.backgroundJob.update({
          where: { id: job.id },
          data: {
            status: "FAILED",
            lastError: message.slice(0, 2000),
            lockedAt: null,
            lockedBy: null,
            completedAt: new Date(),
          },
        });
        summary.failed += 1;
      } else {
        await prisma.backgroundJob.update({
          where: { id: job.id },
          data: {
            status: "PENDING",
            lastError: message.slice(0, 2000),
            lockedAt: null,
            lockedBy: null,
            runAt: new Date(Date.now() + nextBackoffMs(job.attempts)),
          },
        });
        summary.retried += 1;
      }
    }
  }

  return summary;
}

export async function getJobQueueSnapshot(organizationId: string) {
  const [pending, processing, failed, completed] = await Promise.all([
    prisma.backgroundJob.count({ where: { organizationId, status: "PENDING" } }),
    prisma.backgroundJob.count({ where: { organizationId, status: "PROCESSING" } }),
    prisma.backgroundJob.count({ where: { organizationId, status: "FAILED" } }),
    prisma.backgroundJob.count({ where: { organizationId, status: "COMPLETED" } }),
  ]);
  return { pending, processing, failed, completed };
}
