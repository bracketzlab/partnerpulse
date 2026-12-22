import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validations";
import { apiError, getClientIp, isSameOrigin, readJson } from "@/lib/api";
import { enforceRateLimit } from "@/lib/rate-limit";
import { verifyPassword } from "@/lib/password";
import { createSession, sessionCookieOptions, SESSION_COOKIE } from "@/lib/auth";
import { forbidden, unauthorized } from "@/lib/errors";
import { logActivity } from "@/lib/audit";

export const runtime = "nodejs";

// A valid bcrypt hash used only to equalise timing when the email is unknown.
const DUMMY_HASH = "$2a$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW";

export async function POST(req: NextRequest) {
  try {
    if (!isSameOrigin(req)) throw forbidden("Cross-origin request blocked.");
    const ip = getClientIp(req);
    await enforceRateLimit(`login:ip:${ip}`, 30, 10 * 60);

    const body = loginSchema.parse(await readJson(req));
    await enforceRateLimit(`login:account:${body.email}`, 10, 15 * 60);

    const user = await prisma.user.findUnique({
      where: { email: body.email },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
            slug: true,
            senderCompanyName: true,
            complianceAddress: true,
            supportEmail: true,
            website: true,
            defaultStyle: true,
            timezone: true,
            aiModel: true,
            calendarLink: true,
          },
        },
      },
    });

    const passwordOk = await verifyPassword(body.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !user.isActive || !passwordOk) {
      // Small uniform delay blurs user-enumeration timing differences.
      await new Promise((resolve) => setTimeout(resolve, 180));
      throw unauthorized("Invalid email or password.");
    }

    const session = await createSession(user.id, { ip, userAgent: req.headers.get("user-agent") || undefined });
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await logActivity({
      organizationId: user.organizationId,
      userId: user.id,
      action: "auth.login",
      entityType: "User",
      entityId: user.id,
      description: `${user.name} signed in.`,
      ipAddress: ip,
    });

    const response = NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        organizationName: user.organization.name,
      },
    });
    response.cookies.set(SESSION_COOKIE, session.token, sessionCookieOptions(session.expiresAt));
    return response;
  } catch (error) {
    return apiError(error, req);
  }
}
