import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, OAUTH_STATE_COOKIE } from "@/lib/auth";
import { verifyOAuthState } from "@/lib/tokens";
import { exchangeGmailCode, GMAIL_SCOPES } from "@/lib/email/gmail";
import { decryptAccountCredentials, encryptAccountCredentials, toSafeAccount } from "@/lib/email/accounts";
import { logActivity } from "@/lib/audit";
import { getAppUrl, isProduction } from "@/lib/env";
import { logger, describeError } from "@/lib/logger";
import { isAdminRole } from "@/lib/roles";

export const runtime = "nodejs";

function redirectWith(request: NextRequest, path: string) {
  const response = NextResponse.redirect(new URL(path, getAppUrl()));
  response.cookies.set(OAUTH_STATE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction(),
    path: "/",
    maxAge: 0,
  });
  return response;
}

export async function GET(request: NextRequest) {
  const cookieStore = await cookies();
  const stateCookie = cookieStore.get(OAUTH_STATE_COOKIE)?.value || "";
  try {
    const url = request.nextUrl;
    const oauthError = url.searchParams.get("error");
    if (oauthError) {
      logger.warn("Gmail OAuth denied", { oauthError });
      return redirectWith(request, `/email-accounts?error=${encodeURIComponent(oauthError === "access_denied" ? "Google access was cancelled." : "Google could not authorise the account. Please try again.")}`);
    }

    const code = url.searchParams.get("code") || "";
    const state = url.searchParams.get("state") || "";
    if (!code || !state) {
      return redirectWith(request, "/email-accounts?error=Google%20did%20not%20return%20an%20authorisation%20code.");
    }
    const payload = verifyOAuthState(state);
    if (!payload) {
      return redirectWith(request, "/email-accounts?error=The%20Google%20authorisation%20request%20expired%20or%20was%20invalid.%20Please%20try%20again.");
    }
    if (!stateCookie || stateCookie !== payload.nonce) {
      return redirectWith(request, "/email-accounts?error=The%20Google%20authorisation%20session%20did%20not%20match.%20Please%20try%20again.");
    }
    const session = await getCurrentSession();
    if (!session || session.user.id !== payload.userId || session.user.organizationId !== payload.organizationId) {
      return redirectWith(request, "/login");
    }
    if (!isAdminRole(session.user.role)) {
      return redirectWith(request, "/email-accounts?error=Only%20an%20administrator%20can%20connect%20sender%20accounts.");
    }

    const exchanged = await exchangeGmailCode(code);
    const organizationId = session.user.organizationId;
    const existing = await prisma.emailAccount.findFirst({
      where: { organizationId, provider: "GMAIL", email: exchanged.email },
    });
    const hasAnyAccount = await prisma.emailAccount.count({ where: { organizationId } });

    let credentials = exchanged.credentials;
    if (existing) {
      // Google may omit refresh_token on re-consent; preserve the existing one if needed.
      try {
        const old = decryptAccountCredentials<typeof credentials>(existing);
        if (!credentials.refreshToken && old.refreshToken) credentials = { ...credentials, refreshToken: old.refreshToken };
      } catch {
        // old credentials unreadable; use the fresh ones
      }
    } else if (!credentials.refreshToken) {
      return redirectWith(request, "/email-accounts?error=Google%20did%20not%20return%20an%20offline%20refresh%20token.%20Remove%20PartnerPulse%20from%20your%20Google%20account%20permissions%20and%20try%20again.");
    }

    const account = await prisma.$transaction(async (tx) => {
      const data = {
        displayName: exchanged.name || existing?.displayName || exchanged.email.split("@")[0],
        status: "CONNECTED" as const,
        lastError: null as string | null,
        scopes: GMAIL_SCOPES as unknown as object,
        credentialsEncrypted: encryptAccountCredentials(credentials),
      };
      const saved = existing
        ? await tx.emailAccount.update({ where: { id: existing.id }, data })
        : await tx.emailAccount.create({
            data: {
              ...data,
              organizationId,
              provider: "GMAIL",
              email: exchanged.email,
              isDefault: hasAnyAccount === 0,
              createdByUserId: session.user.id,
              dailyLimit: 80,
              hourlyLimit: 20,
              minIntervalSeconds: 45,
            },
          });
      await logActivity(
        {
          organizationId,
          userId: session.user.id,
          action: existing ? "email_account.reconnected" : "email_account.connected",
          entityType: "EmailAccount",
          entityId: saved.id,
          description: `${existing ? "Reconnected" : "Connected"} Gmail sender ${saved.email}.`,
          metadata: { provider: "GMAIL" },
        },
        tx,
      );
      return saved;
    });

    logger.info("Gmail account connected", { accountId: account.id, organizationId });
    return redirectWith(request, `/email-accounts?connected=${encodeURIComponent(toSafeAccount(account).email)}`);
  } catch (error) {
    logger.error("Gmail OAuth callback failed", { error: describeError(error) });
    return redirectWith(request, "/email-accounts?error=We%20could%20not%20connect%20the%20Gmail%20account.%20Please%20try%20again.");
  }
}
