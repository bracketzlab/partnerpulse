import "server-only";
import type { Campaign, EmailAccount, EmailProvider, Organization, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logger, describeError } from "@/lib/logger";
import { logActivity } from "@/lib/audit";
import { ACCOUNT_LIMIT_GUARDRAILS } from "@/lib/constants";
import { buildOutboundEmail, deliverViaProvider, isComplianceAddressConfigured } from "@/lib/email/send";
import { EmailProviderError, describeProviderError } from "@/lib/email/types";
import { getWorkerId } from "@/lib/env";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const LOCK_KEY = "scheduler:campaigns";
const LOCK_TTL_MS = 90_000;

export interface CampaignTickSummary {
  processed: number;
  sent: number;
  failed: number;
  skipped: number;
  blocked: number;
  campaignsCompleted: number;
  locked?: boolean;
}

async function acquireLock(key: string, owner: string, ttlMs: number): Promise<boolean> {
  const rows = await prisma.$queryRaw<Array<{ key: string }>>`
    INSERT INTO "WorkerLock" ("key", "owner", "expiresAt")
    VALUES (${key}, ${owner}, (NOW() AT TIME ZONE 'UTC') + (${ttlMs} * INTERVAL '1 millisecond'))
    ON CONFLICT ("key") DO UPDATE
      SET "owner" = EXCLUDED."owner", "expiresAt" = EXCLUDED."expiresAt"
      WHERE "WorkerLock"."expiresAt" < (NOW() AT TIME ZONE 'UTC')
         OR "WorkerLock"."owner" = ${owner}
    RETURNING "key"
  `;
  return rows.length > 0;
}

async function releaseLock(key: string, owner: string) {
  await prisma.workerLock.deleteMany({ where: { key, owner } }).catch(() => undefined);
}

type CampaignWithRelations = Campaign & { emailAccount: EmailAccount; organization: Organization };

function effectiveLimits(campaign: Campaign, account: EmailAccount) {
  const guardrail = ACCOUNT_LIMIT_GUARDRAILS[account.provider];
  return {
    dailyLimit: Math.max(1, Math.min(campaign.dailyLimit, account.dailyLimit, guardrail.maxDaily)),
    hourlyLimit: Math.max(1, Math.min(campaign.hourlyLimit, account.hourlyLimit, guardrail.maxHourly)),
    minIntervalSeconds: Math.max(campaign.minIntervalSeconds, account.minIntervalSeconds, guardrail.minIntervalSeconds),
  };
}

async function pauseCampaignForError(campaign: CampaignWithRelations, message: string, extra?: Record<string, unknown>) {
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.campaign.updateMany({
      where: { id: campaign.id, status: { in: ["ACTIVE", "SCHEDULED"] } },
      data: { status: "PAUSED", pausedAt: now, lastError: message },
    });
    await logActivity(
      {
        organizationId: campaign.organizationId,
        campaignId: campaign.id,
        action: "campaign.paused",
        entityType: "Campaign",
        entityId: campaign.id,
        description: `Campaign “${campaign.name}” was paused automatically: ${message}`,
        metadata: { reason: message, ...extra },
      },
      tx,
    );
  });
}

async function finalizeIfDone(tx: Prisma.TransactionClient, campaignId: string, now: Date): Promise<boolean> {
  const remaining = await tx.campaignRecipient.count({
    where: { campaignId, status: { in: ["PENDING", "SENDING"] } },
  });
  if (remaining > 0) return false;
  const updated = await tx.campaign.updateMany({
    where: { id: campaignId, status: { in: ["ACTIVE", "SCHEDULED"] } },
    data: { status: "COMPLETED", completedAt: now, nextSendAt: null, lastError: null },
  });
  return updated.count > 0;
}

async function recordPermanentFailure(args: {
  campaign: CampaignWithRelations;
  recipientId: string;
  prospectId: string;
  provider: EmailProvider;
  message: string;
  retryCount: number;
  now: Date;
  kind: "FAILED" | "SKIPPED";
  reasonForRecipient: string;
}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    await tx.campaignRecipient.updateMany({
      where: { id: args.recipientId, status: { in: ["PENDING", "SENDING"] } },
      data: { status: args.kind, failureReason: args.reasonForRecipient },
    });
    if (args.kind === "FAILED") {
      await tx.emailEvent.upsert({
        where: { eventKey: `failed:${args.recipientId}:${args.retryCount}` },
        create: {
          organizationId: args.campaign.organizationId,
          prospectId: args.prospectId,
          campaignId: args.campaign.id,
          campaignRecipientId: args.recipientId,
          emailAccountId: args.campaign.emailAccountId,
          type: "FAILED",
          provider: args.provider,
          eventKey: `failed:${args.recipientId}:${args.retryCount}`,
          occurredAt: args.now,
          metadata: { reason: args.message.slice(0, 800) },
        },
        update: { metadata: { reason: args.message.slice(0, 800) } },
      });
    }
    await logActivity(
      {
        organizationId: args.campaign.organizationId,
        prospectId: args.prospectId,
        campaignId: args.campaign.id,
        action: args.kind === "FAILED" ? "email.failed" : "email.skipped",
        entityType: "CampaignRecipient",
        entityId: args.recipientId,
        description: args.kind === "FAILED" ? `Email failed: ${args.message}` : `Email skipped: ${args.reasonForRecipient}`,
        metadata: { recipientId: args.recipientId },
      },
      tx,
    );
    const completed = await finalizeIfDone(tx, args.campaign.id, args.now);
    if (!completed) {
      await tx.campaign.update({ where: { id: args.campaign.id }, data: { nextSendAt: args.now } });
    }
    return completed;
  });
}

async function handleProviderFailure(args: {
  campaign: CampaignWithRelations;
  recipient: { id: string; prospectId: string; retryCount: number; maxRetries: number };
  error: EmailProviderError;
  now: Date;
  sentCountForSummary: { failed: number; blocked: number };
}): Promise<"completed" | "blocked" | "failed" | "retry"> {
  const { campaign, recipient, error, now } = args;
  const provider = campaign.emailAccount.provider;

  if (error.kind === "AUTH") {
    await prisma.$transaction(async (tx) => {
      await tx.campaignRecipient.updateMany({
        where: { id: recipient.id, status: "SENDING" },
        data: { status: "PENDING", failureReason: `Sending paused: ${error.message}` },
      });
      await tx.campaign.update({
        where: { id: campaign.id },
        data: { status: "PAUSED", pausedAt: now, lastError: error.message },
      });
      await tx.emailAccount.update({
        where: { id: campaign.emailAccountId },
        data: { status: "NEEDS_REATTENTION", lastError: error.message },
      });
      await logActivity(
        {
          organizationId: campaign.organizationId,
          campaignId: campaign.id,
          action: "campaign.paused",
          entityType: "Campaign",
          entityId: campaign.id,
          description: `Campaign “${campaign.name}” paused because the sender account needs attention: ${error.message}`,
          metadata: { provider, recipientId: recipient.id },
        },
        tx,
      );
    });
    args.sentCountForSummary.blocked += 1;
    return "blocked";
  }

  if (error.kind === "RATE_LIMIT") {
    const retryAfter = Math.max(15, error.retryAfterSeconds ?? 300);
    const nextAttempt = new Date(now.getTime() + retryAfter * 1000);
    await prisma.$transaction(async (tx) => {
      await tx.campaignRecipient.updateMany({
        where: { id: recipient.id, status: "SENDING" },
        data: { status: "PENDING", scheduledAt: nextAttempt, failureReason: error.message },
      });
      await tx.campaign.update({
        where: { id: campaign.id },
        data: {
          nextSendAt: nextAttempt,
          lastError: `${error.message} Next attempt after ${nextAttempt.toISOString()}.`,
        },
      });
      await tx.emailAccount.update({
        where: { id: campaign.emailAccountId },
        data: { nextSendAt: nextAttempt },
      });
    });
    args.sentCountForSummary.blocked += 1;
    return "blocked";
  }

  if (error.kind === "INVALID_RECIPIENT" || error.kind === "PERMANENT" || error.kind === "UNKNOWN_OUTCOME") {
    await recordPermanentFailure({
      campaign,
      recipientId: recipient.id,
      prospectId: recipient.prospectId,
      provider,
      message: error.message,
      retryCount: recipient.retryCount,
      now,
      kind: "FAILED",
      reasonForRecipient: error.message,
    });
    args.sentCountForSummary.failed += 1;
    return "failed";
  }

  // TRANSIENT / other retryable errors: exponential backoff, bounded by maxRetries.
  const shouldRetry = error.retryable && recipient.retryCount < recipient.maxRetries;
  if (!shouldRetry) {
    const message = `${error.message} (after ${recipient.retryCount} ${recipient.retryCount === 1 ? "retry" : "retries"})`;
    await recordPermanentFailure({
      campaign,
      recipientId: recipient.id,
      prospectId: recipient.prospectId,
      provider,
      message,
      retryCount: recipient.retryCount,
      now,
      kind: "FAILED",
      reasonForRecipient: message,
    });
    args.sentCountForSummary.failed += 1;
    return "failed";
  }

  const nextRetryCount = recipient.retryCount + 1;
  const backoffSeconds = Math.min(3600, 60 * Math.pow(5, recipient.retryCount)); // 1m, 5m, 25m
  const nextAttempt = new Date(now.getTime() + backoffSeconds * 1000);
  await prisma.$transaction(async (tx) => {
    await tx.campaignRecipient.updateMany({
      where: { id: recipient.id, status: "SENDING" },
      data: {
        status: "PENDING",
        retryCount: nextRetryCount,
        scheduledAt: nextAttempt,
        failureReason: `Temporary failure (attempt ${nextRetryCount} scheduled): ${error.message}`,
      },
    });
    await tx.campaign.update({
      where: { id: campaign.id },
      data: { nextSendAt: nextAttempt, lastError: `Temporary sending failure; retry ${nextRetryCount} scheduled.` },
    });
  });
  return "retry";
}

/**
 * Processes at most one send for a single campaign. Returns the next action to
 * let the outer loop decide whether to continue immediately or stop.
 */
async function processCampaign(
  campaignId: string,
  now: Date,
  summary: CampaignTickSummary,
): Promise<"sent" | "advanced" | "waiting" | "blocked" | "failed" | "retry"> {
  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
    include: { emailAccount: true, organization: true },
  });
  if (!campaign) return "blocked";
  if (!["ACTIVE", "SCHEDULED"].includes(campaign.status)) return "blocked";
  if (campaign.nextSendAt && campaign.nextSendAt.getTime() > now.getTime()) return "waiting";

  const account = campaign.emailAccount;

  if (!isComplianceAddressConfigured(campaign.organization)) {
    await pauseCampaignForError(
      campaign,
      "Add a registered postal address in Settings → Sender & compliance before sending.",
    );
    return "blocked";
  }
  if (account.status !== "CONNECTED") {
    await pauseCampaignForError(campaign, `The sender account ${account.email} needs to be reconnected.`);
    return "blocked";
  }
  if (account.nextSendAt && account.nextSendAt.getTime() > now.getTime()) {
    await prisma.campaign.update({ where: { id: campaign.id }, data: { nextSendAt: account.nextSendAt } });
    return "waiting";
  }

  const limits = effectiveLimits(campaign, account);
  const provider = account.provider;

  // Rolling-window rate controls (24h and 1h), shared across campaigns on this account.
  const dayAgo = new Date(now.getTime() - DAY_MS);
  const hourAgo = new Date(now.getTime() - HOUR_MS);
  const [dailySent, hourlySent, oldestDaily, oldestHourly] = await Promise.all([
    prisma.campaignRecipient.count({ where: { campaign: { emailAccountId: account.id }, sentAt: { gte: dayAgo } } }),
    prisma.campaignRecipient.count({ where: { campaign: { emailAccountId: account.id }, sentAt: { gte: hourAgo } } }),
    prisma.campaignRecipient.findFirst({
      where: { campaign: { emailAccountId: account.id }, sentAt: { gte: dayAgo } },
      orderBy: { sentAt: "asc" },
      select: { sentAt: true },
    }),
    prisma.campaignRecipient.findFirst({
      where: { campaign: { emailAccountId: account.id }, sentAt: { gte: hourAgo } },
      orderBy: { sentAt: "asc" },
      select: { sentAt: true },
    }),
  ]);

  if (dailySent >= limits.dailyLimit) {
    const nextAt = oldestDaily?.sentAt ? new Date(oldestDaily.sentAt.getTime() + DAY_MS + 1000) : new Date(now.getTime() + 5 * 60_000);
    await prisma.campaign.update({
      where: { id: campaign.id },
      data: {
        nextSendAt: nextAt,
        lastError: `Daily sending limit (${limits.dailyLimit}) reached for ${account.email}. Sending resumes automatically as the 24-hour window opens.`,
      },
    });
    return "waiting";
  }
  if (hourlySent >= limits.hourlyLimit) {
    const nextAt = oldestHourly?.sentAt ? new Date(oldestHourly.sentAt.getTime() + HOUR_MS + 1000) : new Date(now.getTime() + 5 * 60_000);
    await prisma.campaign.update({
      where: { id: campaign.id },
      data: {
        nextSendAt: nextAt,
        lastError: `Hourly sending limit (${limits.hourlyLimit}) reached for ${account.email}. Sending resumes automatically when capacity opens.`,
      },
    });
    return "waiting";
  }

  // Find the next candidate; skip stale/invalid rows until one can be sent.
  for (let skipGuard = 0; skipGuard < 25; skipGuard += 1) {
    const candidate = await prisma.campaignRecipient.findFirst({
      where: { campaignId: campaign.id, status: "PENDING", scheduledAt: { lte: now } },
      orderBy: [{ scheduledAt: "asc" }, { id: "asc" }],
      include: {
        prospect: { select: { id: true, status: true } },
        emailDraft: { select: { status: true, isCurrent: true } },
      },
    });

    if (!candidate) {
      const nextPending = await prisma.campaignRecipient.findFirst({
        where: { campaignId: campaign.id, status: { in: ["PENDING", "SENDING"] } },
        orderBy: { scheduledAt: "asc" },
        select: { scheduledAt: true },
      });
      if (!nextPending) {
        const completed = await prisma.$transaction(async (tx) => finalizeIfDone(tx, campaign.id, now));
        if (completed) summary.campaignsCompleted += 1;
        return "advanced";
      }
      await prisma.campaign.update({ where: { id: campaign.id }, data: { nextSendAt: nextPending.scheduledAt } });
      return "waiting";
    }

    const emailNormalized = candidate.email.trim().toLowerCase();

    if (candidate.prospect.status === "UNSUBSCRIBED" || candidate.prospect.status === "BOUNCED") {
      await recordPermanentFailure({
        campaign,
        recipientId: candidate.id,
        prospectId: candidate.prospectId,
        provider,
        message: "Prospect is unsubscribed or bounced.",
        retryCount: candidate.retryCount,
        now,
        kind: "SKIPPED",
        reasonForRecipient: "Prospect status is unsubscribed or bounced.",
      });
      summary.skipped += 1;
      summary.processed += 1;
      continue;
    }

    if (candidate.emailDraft.status !== "APPROVED" || !candidate.emailDraft.isCurrent) {
      await recordPermanentFailure({
        campaign,
        recipientId: candidate.id,
        prospectId: candidate.prospectId,
        provider,
        message: "Source email draft is no longer the approved current version.",
        retryCount: candidate.retryCount,
        now,
        kind: "SKIPPED",
        reasonForRecipient: "Source email draft changed after the campaign was created. Re-approve the email and add it to a new campaign.",
      });
      summary.skipped += 1;
      summary.processed += 1;
      continue;
    }

    const [suppression, unsubscribe, draftRecord] = await Promise.all([
      prisma.suppressionList.findUnique({
        where: { organizationId_emailNormalized: { organizationId: campaign.organizationId, emailNormalized } },
        select: { id: true },
      }),
      prisma.unsubscribeRecord.findUnique({
        where: { organizationId_emailNormalized: { organizationId: campaign.organizationId, emailNormalized } },
        select: { id: true },
      }),
      prisma.emailDraft.findUnique({ where: { id: candidate.emailDraftId }, select: { subject: true, body: true } }),
    ]);

    if (suppression || unsubscribe) {
      await recordPermanentFailure({
        campaign,
        recipientId: candidate.id,
        prospectId: candidate.prospectId,
        provider,
        message: "Recipient is on the suppression or unsubscribe list.",
        retryCount: candidate.retryCount,
        now,
        kind: "SKIPPED",
        reasonForRecipient: "Recipient is on the suppression list. Never contacted.",
      });
      summary.skipped += 1;
      summary.processed += 1;
      continue;
    }

    if (!draftRecord) {
      await recordPermanentFailure({
        campaign,
        recipientId: candidate.id,
        prospectId: candidate.prospectId,
        provider,
        message: "Approved email draft no longer exists.",
        retryCount: candidate.retryCount,
        now,
        kind: "SKIPPED",
        reasonForRecipient: "Approved email draft no longer exists.",
      });
      summary.skipped += 1;
      summary.processed += 1;
      continue;
    }

    // Atomically claim the recipient so no other process can send it.
    const claim = await prisma.campaignRecipient.updateMany({
      where: { id: candidate.id, status: "PENDING" },
      data: { status: "SENDING", lastAttemptAt: now },
    });
    if (claim.count !== 1) continue;

    const outbound = buildOutboundEmail({
      recipient: {
        id: candidate.id,
        campaignId: campaign.id,
        email: candidate.email,
        subject: draftRecord.subject,
        body: draftRecord.body,
        idempotencyKey: candidate.idempotencyKey,
      },
      organization: campaign.organization,
    });

    try {
      const result = await deliverViaProvider({ account, message: outbound });

      const completed = await prisma.$transaction(async (tx) => {
        await tx.campaignRecipient.update({
          where: { id: candidate.id },
          data: {
            status: "SENT",
            sentAt: now,
            failureReason: null,
            providerMessageId: result.providerMessageId,
            providerThreadId: result.providerThreadId ?? null,
          },
        });

        await tx.emailEvent.upsert({
          where: { eventKey: `sent:${candidate.id}` },
          create: {
            organizationId: campaign.organizationId,
            prospectId: candidate.prospectId,
            campaignId: campaign.id,
            campaignRecipientId: candidate.id,
            emailAccountId: account.id,
            type: "SENT",
            provider,
            eventKey: `sent:${candidate.id}`,
            providerEventId: result.providerMessageId,
            occurredAt: now,
            metadata: { providerMessageId: result.providerMessageId, recipientEmail: candidate.email },
          },
          update: { providerEventId: result.providerMessageId },
        });

        await tx.campaign.update({
          where: { id: campaign.id },
          data: {
            lastSentAt: now,
            lastError: null,
            nextSendAt: new Date(now.getTime() + limits.minIntervalSeconds * 1000),
          },
        });

        await tx.emailAccount.update({
          where: { id: account.id },
          data: {
            nextSendAt: new Date(now.getTime() + account.minIntervalSeconds * 1000),
            status: "CONNECTED",
            lastError: null,
            ...(result.updatedCredentialsEncrypted ? { credentialsEncrypted: result.updatedCredentialsEncrypted } : {}),
          },
        });

        await tx.prospect.updateMany({
          where: { id: candidate.prospectId, status: { in: ["NEW", "RESEARCH_PENDING", "RESEARCHED", "NEEDS_REVIEW", "READY"] } },
          data: { status: "CONTACTED" },
        });

        await logActivity(
          {
            organizationId: campaign.organizationId,
            prospectId: candidate.prospectId,
            campaignId: campaign.id,
            action: "email.sent",
            entityType: "CampaignRecipient",
            entityId: candidate.id,
            description: `Sent “${draftRecord.subject.slice(0, 120)}” to ${candidate.email} via ${provider === "GMAIL" ? "Gmail" : provider === "RESEND" ? "Resend" : "SMTP"}.`,
            metadata: { recipientId: candidate.id, provider, providerMessageId: result.providerMessageId },
          },
          tx,
        );

        const hasMore = await tx.campaignRecipient.count({
          where: { campaignId: campaign.id, status: { in: ["PENDING", "SENDING"] } },
        });
        if (hasMore === 0) {
          const didComplete = await finalizeIfDone(tx, campaign.id, now);
          return didComplete;
        }
        return false;
      });

      summary.processed += 1;
      summary.sent += 1;
      if (completed) summary.campaignsCompleted += 1;
      return completed ? "advanced" : "sent";
    } catch (error) {
      if (error instanceof EmailProviderError) {
        logger.warn("Provider send failed", {
          campaignId: campaign.id,
          recipientId: candidate.id,
          kind: error.kind,
          error: error.message,
        });
        const outcome = await handleProviderFailure({
          campaign,
          recipient: {
            id: candidate.id,
            prospectId: candidate.prospectId,
            retryCount: candidate.retryCount,
            maxRetries: candidate.maxRetries,
          },
          error,
          now,
          sentCountForSummary: summary,
        });
        summary.processed += 1;
        return outcome === "completed" ? "advanced" : outcome;
      }

      // Unexpected error: never blindly retry after a claim that may have reached the provider.
      logger.error("Unexpected send error", {
        campaignId: campaign.id,
        recipientId: candidate.id,
        error: describeError(error),
      });
      const message = `Unexpected sending error. To avoid a duplicate email, this recipient was not retried automatically. Verify with the provider, then retry manually if safe.`;
      await recordPermanentFailure({
        campaign,
        recipientId: candidate.id,
        prospectId: candidate.prospectId,
        provider,
        message,
        retryCount: candidate.retryCount,
        now,
        kind: "FAILED",
        reasonForRecipient: message,
      });
      summary.processed += 1;
      summary.failed += 1;
      return "failed";
    }
  }

  // Too many stale rows: check again shortly.
  await prisma.campaign.update({ where: { id: campaign.id }, data: { nextSendAt: new Date(now.getTime() + 1000) } });
  return "waiting";
}

export async function processCampaigns(options: { maxRecipientsPerTick?: number; now?: Date } = {}): Promise<CampaignTickSummary> {
  const summary: CampaignTickSummary = {
    processed: 0,
    sent: 0,
    failed: 0,
    skipped: 0,
    blocked: 0,
    campaignsCompleted: 0,
  };
  const owner = `${getWorkerId()}:${Math.random().toString(36).slice(2, 10)}`;
  const acquired = await acquireLock(LOCK_KEY, owner, LOCK_TTL_MS);
  if (!acquired) {
    return { ...summary, locked: true };
  }

  const max = options.maxRecipientsPerTick ?? 25;
  try {
    while (summary.processed < max) {
      const now = options.now ?? new Date();
      const due = await prisma.campaign.findMany({
        where: {
          status: { in: ["ACTIVE", "SCHEDULED"] },
          OR: [{ nextSendAt: { lte: now } }, { nextSendAt: null }],
        },
        orderBy: [{ nextSendAt: "asc" }, { createdAt: "asc" }],
        take: 10,
        select: { id: true },
      });
      if (!due.length) break;

      let madeProgress = false;
      for (const item of due) {
        if (summary.processed >= max) break;
        const outcome = await processCampaign(item.id, now, summary);
        if (outcome === "sent" || outcome === "failed" || outcome === "advanced") {
          madeProgress = true;
          break; // Re-evaluate due campaigns using the latest state.
        }
      }
      if (!madeProgress) break;
    }
  } catch (error) {
    logger.error("Campaign scheduler tick failed", { error: describeError(error) });
    throw error;
  } finally {
    await releaseLock(LOCK_KEY, owner);
  }

  return summary;
}

/** Cancels pending recipients for a campaign, used when a campaign is stopped. */
export async function cancelPendingRecipients(tx: Prisma.TransactionClient, campaignId: string, reason: string) {
  return tx.campaignRecipient.updateMany({
    where: { campaignId, status: "PENDING" },
    data: { status: "CANCELLED", failureReason: reason },
  });
}

export function describeEmailProviderForEvent(provider: EmailProvider) {
  return provider;
}

export { describeProviderError };
