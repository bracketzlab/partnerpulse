import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { randomToken, sha256Hex } from "@/lib/crypto";
import { isProduction } from "@/lib/env";
import { isAdminRole, type AppRole } from "@/lib/roles";

export const SESSION_COOKIE = "pp_session";
export const OAUTH_STATE_COOKIE = "pp_oauth_state";
export const SESSION_TTL_DAYS = 30;

export interface SessionUser {
  id: string;
  organizationId: string;
  email: string;
  name: string;
  title: string;
  role: AppRole;
  organization: {
    id: string;
    name: string;
    slug: string;
    senderCompanyName: string;
    complianceAddress: string;
    supportEmail: string;
    website: string | null;
    defaultStyle: "PROFESSIONAL_DIRECT" | "CONSULTATIVE" | "SHORT_CONVERSATIONAL";
    timezone: string;
    aiModel: string | null;
    calendarLink: string | null;
  };
}

export interface AuthSession {
  sessionId: string;
  user: SessionUser;
}

function hashToken(token: string) {
  return sha256Hex(`session:${token}`);
}

export async function createSession(userId: string, meta?: { ip?: string; userAgent?: string }) {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
  await prisma.session.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      expiresAt,
      ipAddress: meta?.ip?.slice(0, 100),
      userAgent: meta?.userAgent?.slice(0, 300),
    },
  });
  return { token, expiresAt };
}

export function sessionCookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isProduction(),
    path: "/",
    expires: expiresAt,
  };
}

export async function destroyCurrentSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return;
  await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

export const getCurrentSession = cache(async (): Promise<AuthSession | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      user: {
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
      },
    },
  });

  if (!session) return null;
  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }
  if (!session.user.isActive) return null;

  return {
    sessionId: session.id,
    user: {
      id: session.user.id,
      organizationId: session.user.organizationId,
      email: session.user.email,
      name: session.user.name,
      title: session.user.title,
      role: session.user.role,
      organization: session.user.organization,
    },
  };
});

export async function requireUser(): Promise<AuthSession> {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  return session;
}

export async function requireAdminPage(): Promise<AuthSession> {
  const session = await requireUser();
  if (!isAdminRole(session.user.role)) redirect("/dashboard");
  return session;
}

export async function requestMeta() {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for");
  return {
    ip: forwarded?.split(",")[0]?.trim() || headerList.get("x-real-ip") || undefined,
    userAgent: headerList.get("user-agent") || undefined,
  };
}
