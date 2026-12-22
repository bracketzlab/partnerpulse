import { after, type NextRequest } from "next/server";
import { apiError, getClientIp, jsonOk, requireApiUser } from "@/lib/api";
import { resumeCampaign } from "@/lib/campaigns/actions";
import { processCampaigns } from "@/lib/campaigns/processor";
import { logger, describeError } from "@/lib/logger";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const { id } = await context.params;
    const result = await resumeCampaign({
      organizationId: session.user.organizationId,
      userId: session.user.id,
      campaignId: id,
      ipAddress: getClientIp(req),
    });
    after(async () => {
      try {
        await processCampaigns({ maxRecipientsPerTick: 50 });
      } catch (error) {
        logger.error("Inline campaign processing kick failed", { campaignId: id, error: describeError(error) });
      }
    });
    return jsonOk({ result });
  } catch (error) {
    return apiError(error, req);
  }
}
