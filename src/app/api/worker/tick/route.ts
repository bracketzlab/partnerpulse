import type { NextRequest } from "next/server";
import { apiError, jsonOk, requireCronAuth } from "@/lib/api";
import { getCurrentSession } from "@/lib/auth";
import { runWorkerOnce } from "@/lib/queue/worker";
import { isAdminRole } from "@/lib/roles";

export const runtime = "nodejs";
export const maxDuration = 120;
export const dynamic = "force-dynamic";

async function handle(req: NextRequest) {
  try {
    const session = await getCurrentSession();
    const isAdmin = isAdminRole(session?.user.role);
    if (!isAdmin) requireCronAuth(req);
    const limit = Math.min(25, Math.max(1, Number(req.nextUrl.searchParams.get("limit") || 10) || 10));
    const result = await runWorkerOnce({ maxRecipients: limit, maxJobs: Math.min(10, limit) });
    return jsonOk({ result });
  } catch (error) {
    return apiError(error, req);
  }
}

export async function POST(req: NextRequest) {
  return handle(req);
}

export async function GET(req: NextRequest) {
  return handle(req);
}
