import { prisma, type DbClient } from "@/lib/prisma";
import { logger, describeError } from "@/lib/logger";

export interface ActivityInput {
  organizationId: string;
  userId?: string | null;
  prospectId?: string | null;
  campaignId?: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  description: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export async function logActivity(input: ActivityInput, db: DbClient = prisma) {
  try {
    await db.activityLog.create({
      data: {
        organizationId: input.organizationId,
        userId: input.userId ?? null,
        prospectId: input.prospectId ?? null,
        campaignId: input.campaignId ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        description: input.description,
        metadata: (input.metadata ?? {}) as object,
        ipAddress: input.ipAddress ?? null,
      },
    });
  } catch (error) {
    // Audit logging must never break the primary action.
    logger.error("Failed to write activity log", { action: input.action, error: describeError(error) });
  }
}
