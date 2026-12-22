import type { NextRequest } from "next/server";
import { apiError, getClientIp, jsonOk, readJson, requireApiUser } from "@/lib/api";
import { draftBulkRejectSchema } from "@/lib/validations";
import { enforceUserRateLimit } from "@/lib/rate-limit";
import { rejectDraft } from "@/lib/drafts/actions";
import { isAppError } from "@/lib/errors";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const body = draftBulkRejectSchema.parse(await readJson(req));
    await enforceUserRateLimit(session.user.id, "drafts:bulk", 30, 10 * 60);

    const draftIds = Array.from(new Set(body.draftIds));
    const rejected: string[] = [];
    const skipped: Array<{ id: string; reason: string }> = [];

    for (const draftId of draftIds) {
      try {
        await rejectDraft({
          organizationId: session.user.organizationId,
          userId: session.user.id,
          draftId,
          reason: body.reason,
          ipAddress: getClientIp(req),
        });
        rejected.push(draftId);
      } catch (error) {
        skipped.push({ id: draftId, reason: isAppError(error) ? error.message : "Could not reject this email." });
      }
    }

    return jsonOk({ rejectedCount: rejected.length, rejected, skipped });
  } catch (error) {
    return apiError(error, req);
  }
}
