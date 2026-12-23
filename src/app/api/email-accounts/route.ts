import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, getClientIp, jsonOk, readJson, requireApiUser } from "@/lib/api";
import { resendAccountSchema } from "@/lib/validations";
import { createResendAccount, ensureSmtpAccountForOrganization, toSafeAccount } from "@/lib/email/accounts";
import { isGmailConfigured } from "@/lib/email/gmail";
import { getAiProvider, isSmtpConfigured } from "@/lib/env";
import { conflict } from "@/lib/errors";
import { ADMIN_ROLES } from "@/lib/roles";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const session = await requireApiUser(req);
    await ensureSmtpAccountForOrganization(session.user.organizationId);
    const accounts = await prisma.emailAccount.findMany({
      where: { organizationId: session.user.organizationId },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
      include: {
        _count: { select: { campaigns: true } },
      },
    });
    return jsonOk({
      accounts: accounts.map((account) => ({ ...toSafeAccount(account), campaignCount: account._count.campaigns })),
      capabilities: {
        gmailOAuth: isGmailConfigured(),
        resend: true,
        smtp: isSmtpConfigured(),
        aiProvider: getAiProvider(),
      },
    });
  } catch (error) {
    return apiError(error, req);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireApiUser(req, { roles: ADMIN_ROLES, mutating: true });
    const body = resendAccountSchema.parse(await readJson(req));
    const existing = await prisma.emailAccount.findFirst({
      where: {
        organizationId: session.user.organizationId,
        provider: "RESEND",
        email: body.email,
      },
      select: { id: true },
    });
    if (existing) {
      throw conflict("A Resend account with this sender email already exists.");
    }
    const account = await createResendAccount({
      organizationId: session.user.organizationId,
      userId: session.user.id,
      displayName: body.displayName,
      email: body.email,
      apiKey: body.apiKey,
      dailyLimit: body.dailyLimit,
      hourlyLimit: body.hourlyLimit,
      minIntervalSeconds: body.minIntervalSeconds,
      isDefault: body.isDefault,
      ipAddress: getClientIp(req),
    });
    return jsonOk({ account }, { status: 201 });
  } catch (error) {
    return apiError(error, req);
  }
}
