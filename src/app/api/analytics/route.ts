import type { NextRequest } from "next/server";
import { apiError, jsonOk, requireApiUser } from "@/lib/api";
import { getAnalytics } from "@/lib/analytics";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const session = await requireApiUser(req);
    const daysParam = req.nextUrl.searchParams.get("days");
    const days = daysParam && daysParam !== "all" ? Number(daysParam) : null;
    const campaignId = req.nextUrl.searchParams.get("campaignId") || null;
    const analytics = await getAnalytics(session.user.organizationId, {
      days: Number.isFinite(days) && days !== null ? days : null,
      campaignId,
    });
    return jsonOk({ analytics });
  } catch (error) {
    return apiError(error, req);
  }
}
