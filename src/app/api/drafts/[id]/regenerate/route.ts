import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, jsonOk, requireApiUser } from "@/lib/api";
import { draftRegenerateSchema } from "@/lib/validations";
import { enforceUserRateLimit } from "@/lib/rate-limit";
import { runDraftGeneration } from "@/lib/ai/draft";
import { cancelQueuedRecipientsForDraft } from "@/lib/drafts/actions";
import { conflict, notFound } from "@/lib/errors";

export const runtime = "nodejs";
export const maxDuration = 120;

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
    const organizationId = session.user.organizationId;
    const body = draftRegenerateSchema.parse(await readOptionalBody(req));

    const existing = await prisma.emailDraft.findFirst({
      where: { id, organizationId },
      select: { id: true, prospectId: true, style: true, isCurrent: true },
    });
    if (!existing) throw notFound("Email draft not found.");
    if (!existing.isCurrent) throw conflict("Only the current version of an email can be regenerated.");

    await enforceUserRateLimit(session.user.id, "draft:regenerate", 30, 10 * 60);

    const result = await runDraftGeneration({
      organizationId,
      prospectId: existing.prospectId,
      userId: session.user.id,
      style: body.style ?? existing.style,
      trigger: "regenerate",
      previousDraftId: existing.id,
    });

    const cancelled = await cancelQueuedRecipientsForDraft(
      existing.id,
      organizationId,
      "Email draft was regenerated and requires re-approval before sending.",
    );

    return jsonOk({ draft: result, cancelledQueuedRecipients: cancelled }, { status: 201 });
  } catch (error) {
    return apiError(error, req);
  }
}
