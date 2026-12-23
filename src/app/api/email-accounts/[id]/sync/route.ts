import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, jsonOk, requireApiUser } from "@/lib/api";
import { syncGmailRepliesForAccount } from "@/lib/email/gmail-sync";
import { conflict, notFound } from "@/lib/errors";
import { enforceUserRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 120;

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const { id } = await context.params;
    await enforceUserRateLimit(session.user.id, "email-account:sync", 20, 10 * 60);
    const account = await prisma.emailAccount.findFirst({
      where: { id, organizationId: session.user.organizationId },
      select: { id: true, provider: true, status: true, email: true },
    });
    if (!account) throw notFound("Email account not found.");
    if (account.provider !== "GMAIL") {
      throw conflict("Reply sync is automatic for Resend through webhooks. Manual sync is only available for Gmail; SMTP mailboxes are not synced.");
    }
    if (account.status !== "CONNECTED") {
      throw conflict("Reconnect this Gmail account before syncing replies.");
    }
    const result = await syncGmailRepliesForAccount({
      organizationId: session.user.organizationId,
      accountId: account.id,
      limit: 25,
    });
    return jsonOk({ result, message: `Checked ${result.checked} threads — ${result.replies} replies and ${result.bounces} bounces found.` });
  } catch (error) {
    return apiError(error, req);
  }
}
