-- Track who created each prospect so only that user can edit it.
ALTER TABLE "Prospect" ADD COLUMN "createdByUserId" TEXT;

-- Backfill imported prospects from their import batch owner (manual rows remain NULL).
UPDATE "Prospect" AS p
SET "createdByUserId" = ib."userId"
FROM "ImportBatch" AS ib
WHERE p."importBatchId" = ib."id";

ALTER TABLE "Prospect"
ADD CONSTRAINT "Prospect_createdByUserId_fkey"
FOREIGN KEY ("createdByUserId") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Prospect_createdByUserId_idx" ON "Prospect"("createdByUserId");
