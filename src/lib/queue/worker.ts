import "server-only";
import { prisma } from "@/lib/prisma";
import { logger, describeError } from "@/lib/logger";
import { processDueJobs } from "@/lib/queue/jobs";
import { processCampaigns, type CampaignTickSummary } from "@/lib/campaigns/processor";
import { syncDueGmailAccounts } from "@/lib/email/gmail-sync";

export interface WorkerTickResult {
  jobs: { processed: number; completed: number; failed: number; retried: number } | null;
  campaigns: CampaignTickSummary | null;
  replies: { accounts: number; replies: number; bounces: number } | null;
  errors: string[];
  finishedAt: string;
}

/**
 * One worker tick: AI/background jobs → campaign sending → Gmail reply sync.
 * Each stage is isolated so a failure in one does not block the others.
 */
export async function runWorkerOnce(options: { maxJobs?: number; maxRecipients?: number } = {}): Promise<WorkerTickResult> {
  const errors: string[] = [];
  let jobs: WorkerTickResult["jobs"] = null;
  let campaigns: CampaignTickSummary | null = null;
  let replies: WorkerTickResult["replies"] = null;

  try {
    jobs = await processDueJobs({ limit: options.maxJobs ?? 5 });
  } catch (error) {
    errors.push(`jobs: ${error instanceof Error ? error.message : String(error)}`);
    logger.error("Worker job stage failed", { error: describeError(error) });
  }

  try {
    campaigns = await processCampaigns({ maxRecipientsPerTick: options.maxRecipients ?? 25 });
  } catch (error) {
    errors.push(`campaigns: ${error instanceof Error ? error.message : String(error)}`);
    logger.error("Worker campaign stage failed", { error: describeError(error) });
  }

  try {
    replies = await syncDueGmailAccounts();
  } catch (error) {
    errors.push(`replies: ${error instanceof Error ? error.message : String(error)}`);
    logger.error("Worker reply-sync stage failed", { error: describeError(error) });
  }

  // Opportunistic cleanup keeps transient tables small.
  try {
    await prisma.rateLimitCounter.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 3600_000) } } });
  } catch {
    // non-critical
  }

  return { jobs, campaigns, replies, errors, finishedAt: new Date().toISOString() };
}
