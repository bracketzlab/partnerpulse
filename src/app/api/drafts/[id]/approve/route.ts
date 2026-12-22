import type { NextRequest } from "next/server";
import { apiError, getClientIp, jsonOk, requireApiUser } from "@/lib/api";
import { approveDraft } from "@/lib/drafts/actions";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const { id } = await context.params;
    const result = await approveDraft({
      organizationId: session.user.organizationId,
      userId: session.user.id,
      draftId: id,
      ipAddress: getClientIp(req),
    });
    return jsonOk({ draft: result.draft, alreadyApproved: result.alreadyApproved });
  } catch (error) {
    return apiError(error, req);
  }
}
