import type { NextRequest } from "next/server";
import { apiError, getClientIp, jsonOk, readJson, requireApiUser } from "@/lib/api";
import { draftUpdateSchema } from "@/lib/validations";
import { updateDraft } from "@/lib/drafts/actions";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const { id } = await context.params;
    const body = draftUpdateSchema.parse(await readJson(req));
    const draft = await updateDraft({
      organizationId: session.user.organizationId,
      userId: session.user.id,
      draftId: id,
      subject: body.subject,
      body: body.body,
      ipAddress: getClientIp(req),
    });
    return jsonOk({ draft });
  } catch (error) {
    return apiError(error, req);
  }
}
