import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, jsonOk, requireApiUser } from "@/lib/api";
import { listEligibleProspects } from "@/lib/campaigns/eligibility";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const session = await requireApiUser(req);
    const search = req.nextUrl.searchParams.get("q") || undefined;
    const excludeCampaignId = req.nextUrl.searchParams.get("excludeCampaignId") || undefined;
    const prospects = await listEligibleProspects({
      organizationId: session.user.organizationId,
      search,
      excludeCampaignId,
    });
    return jsonOk({ prospects });
  } catch (error) {
    return apiError(error, req);
  }
}
