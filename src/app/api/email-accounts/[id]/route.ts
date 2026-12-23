import type { NextRequest } from "next/server";
import { apiError, getClientIp, jsonOk, readJson, requireApiUser } from "@/lib/api";
import { accountUpdateSchema } from "@/lib/validations";
import { deleteEmailAccount, updateEmailAccount } from "@/lib/email/accounts";
import { ADMIN_ROLES } from "@/lib/roles";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const session = await requireApiUser(req, { roles: ADMIN_ROLES, mutating: true });
    const { id } = await context.params;
    const body = accountUpdateSchema.parse(await readJson(req));
    const account = await updateEmailAccount({
      organizationId: session.user.organizationId,
      userId: session.user.id,
      accountId: id,
      data: body,
      ipAddress: getClientIp(req),
    });
    return jsonOk({ account });
  } catch (error) {
    return apiError(error, req);
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  try {
    const session = await requireApiUser(req, { roles: ADMIN_ROLES, mutating: true });
    const { id } = await context.params;
    await deleteEmailAccount({
      organizationId: session.user.organizationId,
      userId: session.user.id,
      accountId: id,
      ipAddress: getClientIp(req),
    });
    return jsonOk({ ok: true });
  } catch (error) {
    return apiError(error, req);
  }
}
