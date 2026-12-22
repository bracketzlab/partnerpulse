import type { NextRequest } from "next/server";
import { apiError, getClientIp, jsonOk, requireApiUser } from "@/lib/api";
import { pauseCampaign } from "@/lib/campaigns/actions";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const { id } = await context.params;
    const result = await pauseCampaign({
      organizationId: session.user.organizationId,
      userId: session.user.id,
      campaignId: id,
      ipAddress: getClientIp(req),
    });
    return jsonOk({ result });
  } catch (error) {
    return apiError(error, req);
  }
}
