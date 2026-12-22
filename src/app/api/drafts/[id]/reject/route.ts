import type { NextRequest } from "next/server";
import { apiError, getClientIp, jsonOk, requireApiUser } from "@/lib/api";
import { draftRejectSchema } from "@/lib/validations";
import { rejectDraft } from "@/lib/drafts/actions";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

async function readOptionalBody(req: NextRequest): Promise<unknown> {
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
    const body = draftRejectSchema.parse(await readOptionalBody(req));
    const result = await rejectDraft({
      organizationId: session.user.organizationId,
      userId: session.user.id,
      draftId: id,
      reason: body.reason,
      ipAddress: getClientIp(req),
    });
    return jsonOk({
      draft: result.draft,
      alreadyRejected: result.alreadyRejected,
      cancelledRecipients: result.cancelledRecipients,
    });
  } catch (error) {
    return apiError(error, req);
  }
}
