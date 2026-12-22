import type { NextRequest } from "next/server";
import { apiError, getClientIp, jsonOk, readJson, requireApiUser } from "@/lib/api";
import { enforceRateLimit } from "@/lib/rate-limit";
import { importCommitSchema } from "@/lib/validations";
import { commitImport } from "@/lib/import/commit";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: NextRequest) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    await enforceRateLimit(`user:${session.user.id}:import:commit`, 15, 10 * 60);

    const body = importCommitSchema.parse(await readJson(req));
    const result = await commitImport({
      organizationId: session.user.organizationId,
      userId: session.user.id,
      filename: body.filename,
      fileType: body.fileType,
      mapping: body.mapping,
      rows: body.rows,
      ipAddress: getClientIp(req),
    });
    return jsonOk({ result });
  } catch (error) {
    return apiError(error, req);
  }
}
