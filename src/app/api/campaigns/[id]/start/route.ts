import { after, type NextRequest } from "next/server";
import { apiError, getClientIp, jsonOk, requireApiUser } from "@/lib/api";
import { campaignStartSchema } from "@/lib/validations";
import { startCampaign } from "@/lib/campaigns/actions";
import { processCampaigns } from "@/lib/campaigns/processor";
import { logger, describeError } from "@/lib/logger";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

async function readOptionalJson(req: NextRequest): Promise<unknown> {
  const text = await req.text().catch(() => "");
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const { id } = await context.params;
    const body = campaignStartSchema.parse(await readOptionalJson(req));
    const result = await startCampaign({
      organizationId: session.user.organizationId,
      userId: session.user.id,
      campaignId: id,
      startAt: body.startAt,
      ipAddress: getClientIp(req),
    });
    if (result.processNow) {
      after(async () => {
        try {
          await processCampaigns({ maxRecipientsPerTick: 50 });
        } catch (error) {
          logger.error("Inline campaign processing kick failed", { campaignId: id, error: describeError(error) });
        }
      });
    }
    return jsonOk({ result });
  } catch (error) {
    return apiError(error, req);
  }
}
