import "server-only";
import { prisma } from "@/lib/prisma";
import { encryptAccountCredentials, decryptAccountCredentials, type GmailCredentials } from "@/lib/email/accounts";
import { getFreshGmailCredentials, refreshGmailAccessToken } from "@/lib/email/gmail";
import { EmailProviderError, describeProviderError } from "@/lib/email/types";
import { logActivity } from "@/lib/audit";
import { logger } from "@/lib/logger";

interface GmailMessage {
  id?: string;
  threadId?: string;
  labelIds?: string[];
  snippet?: string;
  payload?: { headers?: Array<{ name?: string; value?: string }> };
}

interface GmailThread {
  id?: string;
  messages?: GmailMessage[];
}

function header(message: GmailMessage, name: string): string {
  const found = message.payload?.headers?.find((item) => (item.name || "").toLowerCase() === name.toLowerCase());
  return found?.value || "";
}

async function fetchThread(threadId: string, accessToken: string): Promise<{ ok: boolean; status: number; thread?: GmailThread }> {
  try {
    const response = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/threads/${encodeURIComponent(threadId)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(15_000),
        cache: "no-store",
      },
    );
    if (!response.ok) return { ok: false, status: response.status };
    return { ok: true, status: response.status, thread: (await response.json()) as GmailThread };
  } catch {
    return { ok: false, status: 0 };
  }
}

export interface ReplySyncResult {
  checked: number;
  replies: number;
  bounces: number;
  authFailed?: boolean;
}

/**
 * Polls Gmail threads for sent campaign messages to detect replies and delivery
 * status notifications (bounces). Idempotent: recipients are only transitioned
 * once (repliedAt / bouncedAt guard), so overlapping workers are safe.
 */
export async function syncGmailRepliesForAccount(input: {
  organizationId: string;
  accountId: string;
  limit?: number;
}): Promise<ReplySyncResult> {
  const account = await prisma.emailAccount.findFirst({
    where: { id: input.accountId, organizationId: input.organizationId, provider: "GMAIL" },
  });
  if (!account) return { checked: 0, replies: 0, bounces: 0 };
  if (account.status !== "CONNECTED") {
    await prisma.emailAccount.update({ where: { id: account.id }, data: { lastSyncAt: new Date() } });
    return { checked: 0, replies: 0, bounces: 0 };
  }

  let credentials: GmailCredentials = decryptAccountCredentials<GmailCredentials>(account);
  let credentialsUpdated = false;
  try {
    const fresh = await getFreshGmailCredentials(credentials);
    if (fresh.updated) {
      credentials = fresh.credentials;
      credentialsUpdated = true;
    }
  } catch (error) {
    if (error instanceof EmailProviderError && error.kind === "AUTH") {
      await prisma.emailAccount.update({
        where: { id: account.id },
        data: { status: "NEEDS_REATTENTION", lastError: error.message, lastSyncAt: new Date() },
      });
      return { checked: 0, replies: 0, bounces: 0, authFailed: true };
    }
    throw error;
  }

  const candidates = await prisma.campaignRecipient.findMany({
    where: {
      campaign: { organizationId: input.organizationId, emailAccountId: account.id },
      providerMessageId: { not: null },
      providerThreadId: { not: null },
      status: { in: ["SENT", "DELIVERED"] },
      repliedAt: null,
    },
    orderBy: { sentAt: "desc" },
    take: input.limit ?? 10,
    select: {
      id: true,
      prospectId: true,
      campaignId: true,
      email: true,
      providerMessageId: true,
      providerThreadId: true,
    },
  });

  const result: ReplySyncResult = { checked: 0, replies: 0, bounces: 0 };
  const ownEmail = account.email.toLowerCase();
  let accessToken = credentials.accessToken;
  let refreshedOn401 = false;

  for (const recipient of candidates) {
    if (!recipient.providerThreadId) continue;
    result.checked += 1;

    let threadResponse = await fetchThread(recipient.providerThreadId, accessToken);
    if (threadResponse.status === 401 && !refreshedOn401) {
      try {
        const token = await refreshGmailAccessToken(credentials.refreshToken);
        accessToken = token.access_token;
        credentials = {
          ...credentials,
          accessToken: token.access_token,
          tokenExpiry: new Date(Date.now() + Math.max(60, token.expires_in || 3600) * 1000).toISOString(),
          ...(token.refresh_token ? { refreshToken: token.refresh_token } : {}),
        };
        credentialsUpdated = true;
        refreshedOn401 = true;
        threadResponse = await fetchThread(recipient.providerThreadId, accessToken);
      } catch (error) {
        if (error instanceof EmailProviderError && error.kind === "AUTH") {
          await prisma.emailAccount.update({
            where: { id: account.id },
            data: {
              status: "NEEDS_REATTENTION",
              lastError: error.message,
              lastSyncAt: new Date(),
              ...(credentialsUpdated ? { credentialsEncrypted: encryptAccountCredentials(credentials) } : {}),
            },
          });
          return { ...result, authFailed: true };
        }
        throw error;
      }
    }
    if (!threadResponse.ok || !threadResponse.thread) continue;

    const externalMessages = (threadResponse.thread.messages ?? []).filter((message) => {
      if (!message.id || message.id === recipient.providerMessageId) return false;
      if (message.labelIds?.includes("SENT")) return false;
      const from = header(message, "From").toLowerCase();
      if (!from) return false;
      return !from.includes(ownEmail);
    });

    let replyMessage: GmailMessage | null = null;
    let bounceMessage: GmailMessage | null = null;
    for (const message of externalMessages) {
      const from = header(message, "From").toLowerCase();
      const subject = header(message, "Subject").toLowerCase();
      const isBounce =
        /mailer-daemon|postmaster|mail delivery subsystem/.test(from) ||
        /delivery status notification|undeliverable|delivery incomplete|failure notice|returned mail/.test(subject);
      if (isBounce) {
        bounceMessage = bounceMessage ?? message;
      } else {
        replyMessage = replyMessage ?? message;
      }
    }

    if (replyMessage) {
      const now = new Date();
      const excerpt = (replyMessage.snippet || "").slice(0, 1000) || null;
      const messageId = replyMessage.id!;
      const recorded = await prisma.$transaction(async (tx) => {
        const updated = await tx.campaignRecipient.updateMany({
          where: { id: recipient.id, repliedAt: null, status: { in: ["SENT", "DELIVERED"] } },
          data: { status: "REPLIED", repliedAt: now, replyExcerpt: excerpt },
        });
        if (updated.count === 0) return false;

        await tx.emailEvent.upsert({
          where: { eventKey: `gmail-reply:${recipient.id}:${messageId}` },
          create: {
            organizationId: input.organizationId,
            prospectId: recipient.prospectId,
            campaignId: recipient.campaignId,
            campaignRecipientId: recipient.id,
            emailAccountId: account.id,
            type: "REPLIED",
            provider: "GMAIL",
            eventKey: `gmail-reply:${recipient.id}:${messageId}`,
            providerEventId: messageId,
            occurredAt: now,
            metadata: { threadId: recipient.providerThreadId, excerpt },
          },
          update: {},
        });

        await tx.prospect.updateMany({
          where: { id: recipient.prospectId, status: { notIn: ["UNSUBSCRIBED", "ARCHIVED"] } },
          data: { status: "REPLIED" },
        });

        await logActivity(
          {
            organizationId: input.organizationId,
            prospectId: recipient.prospectId,
            campaignId: recipient.campaignId,
            action: "reply.received",
            entityType: "CampaignRecipient",
            entityId: recipient.id,
            description: `Reply detected in Gmail from ${recipient.email}.`,
            metadata: { source: "gmail_sync", messageId, excerpt },
          },
          tx,
        );
        return true;
      });
      if (recorded) result.replies += 1;
      continue;
    }

    if (bounceMessage) {
      const now = new Date();
      const messageId = bounceMessage.id!;
      const detail = (bounceMessage.snippet || "Delivery status notification received in Gmail.").slice(0, 1000);
      const recorded = await prisma.$transaction(async (tx) => {
        const updated = await tx.campaignRecipient.updateMany({
          where: { id: recipient.id, repliedAt: null, status: { in: ["SENT", "DELIVERED"] } },
          data: { status: "BOUNCED", bouncedAt: now, failureReason: detail },
        });
        if (updated.count === 0) return false;

        await tx.emailEvent.upsert({
          where: { eventKey: `gmail-bounce:${recipient.id}:${messageId}` },
          create: {
            organizationId: input.organizationId,
            prospectId: recipient.prospectId,
            campaignId: recipient.campaignId,
            campaignRecipientId: recipient.id,
            emailAccountId: account.id,
            type: "BOUNCED",
            provider: "GMAIL",
            eventKey: `gmail-bounce:${recipient.id}:${messageId}`,
            providerEventId: messageId,
            occurredAt: now,
            metadata: { threadId: recipient.providerThreadId, detail },
          },
          update: {},
        });

        const emailNormalized = recipient.email.trim().toLowerCase();
        await tx.suppressionList.upsert({
          where: { organizationId_emailNormalized: { organizationId: input.organizationId, emailNormalized } },
          create: {
            organizationId: input.organizationId,
            email: recipient.email,
            emailNormalized,
            reason: "HARD_BOUNCE",
            notes: "Automatically suppressed after a Gmail delivery status notification.",
          },
          update: {},
        });

        await tx.prospect.updateMany({
          where: { id: recipient.prospectId, status: { notIn: ["UNSUBSCRIBED", "ARCHIVED"] } },
          data: { status: "BOUNCED" },
        });

        await logActivity(
          {
            organizationId: input.organizationId,
            prospectId: recipient.prospectId,
            campaignId: recipient.campaignId,
            action: "bounce.detected",
            entityType: "CampaignRecipient",
            entityId: recipient.id,
            description: `Bounce detected in Gmail for ${recipient.email}; address suppressed.`,
            metadata: { source: "gmail_sync", messageId, detail },
          },
          tx,
        );
        return true;
      });
      if (recorded) result.bounces += 1;
    }
  }

  await prisma.emailAccount.update({
    where: { id: account.id },
    data: {
      lastSyncAt: new Date(),
      lastError: null,
      ...(credentialsUpdated ? { credentialsEncrypted: encryptAccountCredentials(credentials) } : {}),
    },
  });

  return result;
}

export async function syncDueGmailAccounts(limit = 3): Promise<{ accounts: number; replies: number; bounces: number }> {
  const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
  const accounts = await prisma.emailAccount.findMany({
    where: {
      provider: "GMAIL",
      status: "CONNECTED",
      OR: [{ lastSyncAt: null }, { lastSyncAt: { lt: fiveMinutesAgo } }],
    },
    orderBy: { lastSyncAt: "asc" },
    take: limit,
    select: { id: true, organizationId: true },
  });
  let replies = 0;
  let bounces = 0;
  for (const account of accounts) {
    try {
      const res = await syncGmailRepliesForAccount({
        organizationId: account.organizationId,
        accountId: account.id,
      });
      replies += res.replies;
      bounces += res.bounces;
    } catch (error) {
      logger.error("Gmail reply sync failed", { accountId: account.id, error: describeProviderError(error) });
    }
  }
  return { accounts: accounts.length, replies, bounces };
}
