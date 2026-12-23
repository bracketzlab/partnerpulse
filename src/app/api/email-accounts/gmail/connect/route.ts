import { NextResponse, type NextRequest } from "next/server";
import { apiError, requireApiUser } from "@/lib/api";
import { randomToken } from "@/lib/crypto";
import { OAUTH_STATE_COOKIE } from "@/lib/auth";
import { isProduction } from "@/lib/env";
import { signOAuthState } from "@/lib/tokens";
import { buildGmailAuthUrl } from "@/lib/email/gmail";
import { badRequest } from "@/lib/errors";
import { ADMIN_ROLES } from "@/lib/roles";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const session = await requireApiUser(req, { roles: ADMIN_ROLES });
    const nonce = randomToken(24);
    const state = signOAuthState({
      userId: session.user.id,
      organizationId: session.user.organizationId,
      nonce,
      exp: Date.now() + 10 * 60 * 1000,
    });
    let url: string;
    try {
      url = buildGmailAuthUrl(state);
    } catch (error) {
      throw badRequest(error instanceof Error ? error.message : "Gmail OAuth is not configured.");
    }
    const response = NextResponse.json({ url });
    response.cookies.set(OAUTH_STATE_COOKIE, nonce, {
      httpOnly: true,
      sameSite: "lax",
      secure: isProduction(),
      path: "/",
      maxAge: 10 * 60,
    });
    return response;
  } catch (error) {
    return apiError(error, req);
  }
}
