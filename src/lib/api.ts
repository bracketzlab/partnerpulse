import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { getCurrentSession, type AuthSession } from "@/lib/auth";
import { AppError, forbidden, tooManyRequests, unauthorized } from "@/lib/errors";
import { logger, describeError } from "@/lib/logger";
import { ConfigurationError, getAppUrl } from "@/lib/env";
import type { UserRole } from "@prisma/client";

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "127.0.0.1";
}

export function getRequestOrigin(req: NextRequest): string {
  const forwardedHost = req.headers.get("x-forwarded-host");
  const forwardedProto = req.headers.get("x-forwarded-proto");
  if (forwardedHost) {
    return `${forwardedProto || req.nextUrl.protocol.replace(":", "")}://${forwardedHost}`;
  }
  return req.nextUrl.origin;
}

export function isSameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // Non-browser clients (webhooks, cron, curl) may omit Origin.
  if (origin === "null") return false;
  const allowed = new Set<string>();
  try {
    allowed.add(new URL(getAppUrl()).origin);
  } catch {
    // ignore malformed APP_URL
  }
  allowed.add(getRequestOrigin(req));
  try {
    const host = req.headers.get("host");
    if (host) allowed.add(`${req.nextUrl.protocol}//${host}`);
  } catch {
    // ignore
  }
  return allowed.has(origin);
}

export interface ApiAuthOptions {
  roles?: UserRole[];
  mutating?: boolean;
}

/**
 * Authenticates an API request, enforces role permissions and same-origin checks
 * for browser mutations (defence-in-depth alongside SameSite cookies).
 */
export async function requireApiUser(req: NextRequest, options: ApiAuthOptions = {}): Promise<AuthSession> {
  const session = await getCurrentSession();
  if (!session) throw unauthorized();
  if (options.roles && !options.roles.includes(session.user.role)) {
    throw forbidden();
  }
  if (options.mutating && !isSameOrigin(req)) {
    throw forbidden("Cross-origin request blocked.");
  }
  return session;
}

export function jsonOk<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function apiError(error: unknown, req?: NextRequest): NextResponse {
  if (error instanceof AppError) {
    const headers: Record<string, string> = {};
    if (error.status === 429) {
      const details = error.details as { retryAfterSeconds?: number } | undefined;
      headers["Retry-After"] = String(Math.max(1, Math.ceil(details?.retryAfterSeconds ?? 60)));
    }
    return NextResponse.json(
      { error: { code: error.code, message: error.message, details: error.details } },
      { status: error.status, headers },
    );
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Some fields are invalid. Please review and try again.",
          details: error.flatten(),
        },
      },
      { status: 422 },
    );
  }
  if (error instanceof ConfigurationError) {
    logger.error("Configuration error", { message: error.message, path: req?.nextUrl.pathname });
    return NextResponse.json(
      { error: { code: "CONFIGURATION_ERROR", message: error.message } },
      { status: 503 },
    );
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return NextResponse.json(
        { error: { code: "CONFLICT", message: "A record with these details already exists." } },
        { status: 409 },
      );
    }
    if (error.code === "P2025") {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "The requested record no longer exists." } },
        { status: 404 },
      );
    }
    if (error.code === "P2003") {
      return NextResponse.json(
        { error: { code: "CONFLICT", message: "This record is still referenced by other data." } },
        { status: 409 },
      );
    }
  }
  logger.error("Unhandled API error", {
    path: req?.nextUrl.pathname,
    method: req?.method,
    error: describeError(error),
  });
  return NextResponse.json(
    { error: { code: "INTERNAL_ERROR", message: "Something went wrong on our side. Please try again." } },
    { status: 500 },
  );
}

export async function readJson(req: NextRequest): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new AppError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }
}

export function parseSearchParams(req: NextRequest) {
  return req.nextUrl.searchParams;
}

export function requireCronAuth(req: NextRequest) {
  const secret = process.env.CRON_SECRET || "";
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!secret || !token || token !== secret) {
    throw new AppError(401, "UNAUTHORIZED", "Invalid worker credentials.");
  }
}
