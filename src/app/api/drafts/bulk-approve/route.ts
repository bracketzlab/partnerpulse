import type { NextRequest } from "next/server";
import { apiError, getClientIp, jsonOk, readJson, requireApiUser } from "@/lib/api";
import { draftBulkIdsSchema } from "@/lib/validations";
import { enforceUserRateLimit } from "@/lib/rate-limit";
import { approveDraft } from "@/lib/drafts/actions";
import { isAppError } from "@/lib/errors";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const body = draftBulkIdsSchema.parse(await readJson(req));
    await enforceUserRateLimit(session.user.id, "drafts:bulk", 30, 10 * 60);

    const draftIds = Array.from(new Set(body.draftIds));
    const approved: string[] = [];
    const skipped: Array<{ id: string; reason: string }> = [];

    for (const draftId of draftIds) {
      try {
        await approveDraft({
          organizationId: session.user.organizationId,
          userId: session.user.id,
          draftId,
          ipAddress: getClientIp(req),
        });
        approved.push(draftId);
      } catch (error) {
        skipped.push({ id: draftId, reason: isAppError(error) ? error.message : "Could not approve this email." });
      }
    }

    return jsonOk({ approvedCount: approved.length, approved, skipped });
  } catch (error) {
    return apiError(error, req);
  }
}
