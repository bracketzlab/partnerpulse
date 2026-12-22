import { NextResponse, type NextRequest } from "next/server";
import { apiError, isSameOrigin } from "@/lib/api";
import { destroyCurrentSession, SESSION_COOKIE } from "@/lib/auth";
import { forbidden } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/audit";
import { getCurrentSession } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    if (!isSameOrigin(req)) throw forbidden("Cross-origin request blocked.");
    const session = await getCurrentSession();
    await destroyCurrentSession();
    if (session) {
      await logActivity({
        organizationId: session.user.organizationId,
        userId: session.user.id,
        action: "auth.logout",
        entityType: "User",
        entityId: session.user.id,
        description: `${session.user.name} signed out.`,
      }).catch(() => undefined);
    }
    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
    return response;
  } catch (error) {
    return apiError(error, req);
  }
}

export async function GET() {
  // Optional helper for debugging; never exposes secrets.
  const session = await getCurrentSession();
  return NextResponse.json({ authenticated: Boolean(session) });
}
