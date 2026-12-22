import type { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiError, getClientIp, jsonOk, readJson, requireApiUser } from "@/lib/api";
import { getCampaignDetail } from "@/lib/campaigns/query";
import { conflict, notFound } from "@/lib/errors";
import { logActivity } from "@/lib/audit";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

const patchSchema = z
  .object({
    name: z.string().trim().min(1, "Campaign name is required").max(120).optional(),
    description: z
      .preprocess((value) => (typeof value === "string" && value.trim() === "" ? null : value), z.string().trim().max(1000).nullable().optional())
      .transform((value) => value ?? undefined),
  })
  .refine((data) => data.name !== undefined || data.description !== undefined, { message: "Nothing to update." });

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const session = await requireApiUser(req);
    const { id } = await context.params;
    const detail = await getCampaignDetail(session.user.organizationId, id);
    return jsonOk(detail);
  } catch (error) {
    return apiError(error, req);
  }
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const { id } = await context.params;
    const organizationId = session.user.organizationId;
    const campaign = await prisma.campaign.findFirst({ where: { id, organizationId }, select: { id: true, status: true } });
    if (!campaign) throw notFound("Campaign not found.");
    if (campaign.status !== "DRAFT") {
      throw conflict("Only draft campaigns can be edited. Pause or stop a live campaign to change its settings.");
    }
    const body = patchSchema.parse(await readJson(req));
    const updated = await prisma.campaign.update({
      where: { id: campaign.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
      },
    });
    await logActivity({
      organizationId,
      userId: session.user.id,
      campaignId: campaign.id,
      action: "campaign.updated",
      entityType: "Campaign",
      entityId: campaign.id,
      description: `Updated draft campaign details for “${updated.name}”.`,
      ipAddress: getClientIp(req),
    });
    return jsonOk({ campaign: updated });
  } catch (error) {
    return apiError(error, req);
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const { id } = await context.params;
    const organizationId = session.user.organizationId;
    const campaign = await prisma.campaign.findFirst({ where: { id, organizationId }, select: { id: true, status: true, name: true } });
    if (!campaign) throw notFound("Campaign not found.");
    if (campaign.status !== "DRAFT") {
      throw conflict("Only draft campaigns can be deleted. Stop a live campaign to keep its sending history.");
    }
    await prisma.$transaction(async (tx) => {
      await tx.campaign.delete({ where: { id: campaign.id } });
      await logActivity(
        {
          organizationId,
          userId: session.user.id,
          action: "campaign.deleted",
          entityType: "Campaign",
          entityId: campaign.id,
          description: `Deleted draft campaign “${campaign.name}” and released its queued prospects.`,
          ipAddress: getClientIp(req),
        },
        tx,
      );
    });
    return jsonOk({ ok: true });
  } catch (error) {
    return apiError(error, req);
  }
}
