import "server-only";
import type { EmailAccount, EmailProvider, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ACCOUNT_LIMIT_GUARDRAILS } from "@/lib/constants";
import { AppError, conflict, notFound, unprocessable } from "@/lib/errors";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { logActivity } from "@/lib/audit";
import { getSmtpConfig } from "@/lib/env";

export interface GmailCredentials {
  accessToken: string;
  refreshToken: string;
  tokenExpiry: string;
  scope?: string;
  tokenType?: string;
  email?: string;
}

export interface ResendCredentials {
  apiKey: string;
}

export interface SmtpCredentials {
  source: "env";
}

export type StoredCredentials = GmailCredentials | ResendCredentials | SmtpCredentials;

function providerLabel(provider: EmailProvider) {
  switch (provider) {
    case "GMAIL":
      return "Gmail";
    case "RESEND":
      return "Resend";
    case "SMTP":
      return "SMTP";
  }
}

export type SafeEmailAccount = Omit<EmailAccount, "credentialsEncrypted">;

export function toSafeAccount(account: EmailAccount): SafeEmailAccount {
  const { credentialsEncrypted: _secret, ...safe } = account;
  return safe;
}

export function decryptAccountCredentials<T extends StoredCredentials = StoredCredentials>(account: EmailAccount): T {
  try {
    return JSON.parse(decryptSecret(account.credentialsEncrypted)) as T;
  } catch {
    throw new AppError(
      409,
      "ACCOUNT_CREDENTIALS_UNREADABLE",
      "Stored credentials for this email account could not be decrypted. Reconnect the account.",
    );
  }
}

export function encryptAccountCredentials(credentials: StoredCredentials): string {
  return encryptSecret(JSON.stringify(credentials));
}

export interface AccountLimitInput {
  dailyLimit?: number;
  hourlyLimit?: number;
  minIntervalSeconds?: number;
}

export function defaultAccountLimits(provider: EmailProvider): Required<AccountLimitInput> {
  const guardrail = ACCOUNT_LIMIT_GUARDRAILS[provider];
  return {
    dailyLimit: guardrail.defaultDaily,
    hourlyLimit: guardrail.defaultHourly,
    minIntervalSeconds: guardrail.defaultIntervalSeconds,
  };
}

/**
 * Enforces provider-compliant conservative caps. Users may choose lower limits,
 * never limits above these ceilings.
 */
export function validateAccountLimits(
  provider: EmailProvider,
  limits: AccountLimitInput,
  current?: { dailyLimit: number; hourlyLimit: number; minIntervalSeconds: number },
): Required<AccountLimitInput> {
  const guardrail = ACCOUNT_LIMIT_GUARDRAILS[provider];
  const defaults = defaultAccountLimits(provider);
  const dailyLimit = limits.dailyLimit ?? current?.dailyLimit ?? defaults.dailyLimit;
  const hourlyLimit = limits.hourlyLimit ?? current?.hourlyLimit ?? defaults.hourlyLimit;
  const minIntervalSeconds = limits.minIntervalSeconds ?? current?.minIntervalSeconds ?? defaults.minIntervalSeconds;

  if (!Number.isInteger(dailyLimit) || dailyLimit < 1) throw unprocessable("Daily limit must be a whole number of at least 1.");
  if (!Number.isInteger(hourlyLimit) || hourlyLimit < 1) throw unprocessable("Hourly limit must be a whole number of at least 1.");
  if (!Number.isInteger(minIntervalSeconds) || minIntervalSeconds < guardrail.minIntervalSeconds) {
    throw unprocessable(
      `Minimum interval for ${providerLabel(provider)} must be at least ${guardrail.minIntervalSeconds} seconds to respect provider rate limits.`,
    );
  }
  if (dailyLimit > guardrail.maxDaily) {
    throw unprocessable(
      `Daily limit for ${providerLabel(provider)} cannot exceed ${guardrail.maxDaily} emails — PartnerPulse keeps sending conservative to protect deliverability and stay within provider limits.`,
    );
  }
  if (hourlyLimit > guardrail.maxHourly) {
    throw unprocessable(`Hourly limit for ${providerLabel(provider)} cannot exceed ${guardrail.maxHourly} emails.`);
  }
  if (hourlyLimit > dailyLimit) {
    throw unprocessable("Hourly limit cannot be higher than the daily limit.");
  }
  return { dailyLimit, hourlyLimit, minIntervalSeconds };
}

export function validateCampaignLimits(
  account: Pick<EmailAccount, "provider" | "dailyLimit" | "hourlyLimit" | "minIntervalSeconds">,
  limits: Required<AccountLimitInput>,
): Required<AccountLimitInput> {
  const guardrail = ACCOUNT_LIMIT_GUARDRAILS[account.provider];
  if (limits.dailyLimit < 1 || limits.hourlyLimit < 1) {
    throw unprocessable("Daily and hourly limits must be at least 1.");
  }
  if (limits.hourlyLimit > limits.dailyLimit) {
    throw unprocessable("Hourly limit cannot be higher than the daily limit.");
  }
  if (limits.dailyLimit > account.dailyLimit) {
    throw unprocessable(`Campaign daily limit cannot exceed the sender account's limit of ${account.dailyLimit}.`);
  }
  if (limits.hourlyLimit > account.hourlyLimit) {
    throw unprocessable(`Campaign hourly limit cannot exceed the sender account's limit of ${account.hourlyLimit}.`);
  }
  if (limits.minIntervalSeconds < Math.max(account.minIntervalSeconds, guardrail.minIntervalSeconds)) {
    throw unprocessable(
      `Minimum interval must be at least ${Math.max(account.minIntervalSeconds, guardrail.minIntervalSeconds)} seconds for this sender account.`,
    );
  }
  if (limits.dailyLimit > guardrail.maxDaily || limits.hourlyLimit > guardrail.maxHourly) {
    throw unprocessable("Campaign limits exceed PartnerPulse's provider-compliant ceilings.");
  }
  return limits;
}

/**
 * Ensures the environment-configured SMTP mailbox exists as a connected sender
 * account for this organization. Managed entirely via SMTP_* env variables.
 */
export async function ensureSmtpAccountForOrganization(organizationId: string) {
  const config = getSmtpConfig();
  if (!config.configured) return null;
  const email = config.fromEmail.toLowerCase();
  const displayName = config.fromName;

  const existing = await prisma.emailAccount.findFirst({
    where: { organizationId, provider: "SMTP" },
  });

  if (existing) {
    if (
      existing.email !== email ||
      existing.displayName !== displayName ||
      existing.status !== "CONNECTED" ||
      existing.lastError
    ) {
      return prisma.emailAccount.update({
        where: { id: existing.id },
        data: { email, displayName, status: "CONNECTED", lastError: null },
      });
    }
    return existing;
  }

  const existingDefault = await prisma.emailAccount.findFirst({
    where: { organizationId, isDefault: true },
    select: { id: true },
  });
  const limits = defaultAccountLimits("SMTP");
  const makeDefault = !existingDefault;

  return prisma.$transaction(async (tx) => {
    if (makeDefault) {
      await tx.emailAccount.updateMany({ where: { organizationId }, data: { isDefault: false } });
    }
    return tx.emailAccount.create({
      data: {
        organizationId,
        provider: "SMTP",
        email,
        displayName,
        status: "CONNECTED",
        isDefault: makeDefault,
        credentialsEncrypted: encryptAccountCredentials({ source: "env" }),
        ...limits,
      },
    });
  });
}

export async function createResendAccount(input: {
  organizationId: string;
  userId: string;
  displayName: string;
  email: string;
  apiKey: string;
  dailyLimit?: number;
  hourlyLimit?: number;
  minIntervalSeconds?: number;
  isDefault?: boolean;
  ipAddress?: string;
}) {
  const limits = validateAccountLimits("RESEND", {
    dailyLimit: input.dailyLimit,
    hourlyLimit: input.hourlyLimit,
    minIntervalSeconds: input.minIntervalSeconds,
  });
  const email = input.email.trim().toLowerCase();
  // The first connected sender becomes the default. A seeded or disconnected
  // account that is not the default should not prevent that.
  const existingDefault = await prisma.emailAccount.findFirst({
    where: { organizationId: input.organizationId, isDefault: true },
    select: { id: true },
  });
  const makeDefault = input.isDefault === true || !existingDefault;

  const account = await prisma.$transaction(async (tx) => {
    if (makeDefault) {
      await tx.emailAccount.updateMany({ where: { organizationId: input.organizationId }, data: { isDefault: false } });
    }
    const created = await tx.emailAccount.create({
      data: {
        organizationId: input.organizationId,
        provider: "RESEND",
        email,
        displayName: input.displayName.trim(),
        status: "CONNECTED",
        isDefault: makeDefault,
        credentialsEncrypted: encryptAccountCredentials({ apiKey: input.apiKey.trim() }),
        ...limits,
        createdByUserId: input.userId,
      },
    });
    await logActivity(
      {
        organizationId: input.organizationId,
        userId: input.userId,
        action: "email_account.created",
        entityType: "EmailAccount",
        entityId: created.id,
        description: `Connected Resend sender account ${email}.`,
        metadata: { provider: "RESEND", ...limits },
        ipAddress: input.ipAddress,
      },
      tx,
    );
    return created;
  });

  return toSafeAccount(account);
}

export async function updateEmailAccount(input: {
  organizationId: string;
  userId: string;
  accountId: string;
  data: {
    displayName?: string;
    apiKey?: string;
    dailyLimit?: number;
    hourlyLimit?: number;
    minIntervalSeconds?: number;
    isDefault?: boolean;
  };
  ipAddress?: string;
}) {
  const account = await prisma.emailAccount.findFirst({
    where: { id: input.accountId, organizationId: input.organizationId },
  });
  if (!account) throw notFound("Email account not found.");

  if (input.data.apiKey && account.provider !== "RESEND") {
    throw unprocessable("API keys can only be updated for Resend accounts. Reconnect Gmail through OAuth instead.");
  }
  if (account.provider === "SMTP" && input.data.displayName !== undefined) {
    throw unprocessable("The SMTP sender identity is managed by the server SMTP_* environment variables.");
  }

  const limits = validateAccountLimits(
    account.provider,
    {
      dailyLimit: input.data.dailyLimit,
      hourlyLimit: input.data.hourlyLimit,
      minIntervalSeconds: input.data.minIntervalSeconds,
    },
    { dailyLimit: account.dailyLimit, hourlyLimit: account.hourlyLimit, minIntervalSeconds: account.minIntervalSeconds },
  );

  const updateData: Prisma.EmailAccountUpdateInput = {
    ...(input.data.displayName !== undefined ? { displayName: input.data.displayName.trim() } : {}),
    ...limits,
  };

  if (input.data.apiKey) {
    updateData.credentialsEncrypted = encryptAccountCredentials({ apiKey: input.data.apiKey.trim() });
    updateData.status = "CONNECTED";
    updateData.lastError = null;
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (input.data.isDefault === true) {
      await tx.emailAccount.updateMany({
        where: { organizationId: input.organizationId, id: { not: account.id } },
        data: { isDefault: false },
      });
      updateData.isDefault = true;
    } else if (input.data.isDefault === false) {
      updateData.isDefault = false;
    }

    const result = await tx.emailAccount.update({ where: { id: account.id }, data: updateData });
    await logActivity(
      {
        organizationId: input.organizationId,
        userId: input.userId,
        action: "email_account.updated",
        entityType: "EmailAccount",
        entityId: account.id,
        description: `Updated sender account ${account.email}.`,
        metadata: {
          limitsChanged:
            limits.dailyLimit !== account.dailyLimit ||
            limits.hourlyLimit !== account.hourlyLimit ||
            limits.minIntervalSeconds !== account.minIntervalSeconds,
          credentialsRotated: Boolean(input.data.apiKey),
          isDefault: result.isDefault,
        },
        ipAddress: input.ipAddress,
      },
      tx,
    );
    return result;
  });

  return toSafeAccount(updated);
}

export async function deleteEmailAccount(input: {
  organizationId: string;
  userId: string;
  accountId: string;
  ipAddress?: string;
}) {
  const account = await prisma.emailAccount.findFirst({
    where: { id: input.accountId, organizationId: input.organizationId },
    include: { _count: { select: { campaigns: true } } },
  });
  if (!account) throw notFound("Email account not found.");
  if (account.provider === "SMTP") {
    throw conflict("This sender is managed by the server SMTP_* environment variables and cannot be removed here.");
  }
  if (account._count.campaigns > 0) {
    throw conflict("This sender account is referenced by one or more campaigns and cannot be deleted. Disconnect it after those campaigns are complete.");
  }

  await prisma.$transaction(async (tx) => {
    await tx.emailAccount.delete({ where: { id: account.id } });
    if (account.isDefault) {
      const next = await tx.emailAccount.findFirst({
        where: { organizationId: input.organizationId },
        orderBy: { createdAt: "asc" },
      });
      if (next) await tx.emailAccount.update({ where: { id: next.id }, data: { isDefault: true } });
    }
    await logActivity(
      {
        organizationId: input.organizationId,
        userId: input.userId,
        action: "email_account.deleted",
        entityType: "EmailAccount",
        entityId: account.id,
        description: `Removed sender account ${account.email}.`,
        ipAddress: input.ipAddress,
      },
      tx,
    );
  });
}
