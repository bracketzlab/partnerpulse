import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { badRequest } from "@/lib/errors";
import { IMPORT_FIELD_KEYS, type ImportFieldKey } from "@/lib/constants";
import { evaluateImportRows, normalizeEmail, type ColumnMapping, type ImportRow } from "@/lib/import/process";
import { logActivity } from "@/lib/audit";

export interface CommitImportInput {
  organizationId: string;
  userId: string;
  filename: string;
  fileType?: string;
  mapping: Record<string, string | null>;
  rows: ImportRow[];
  ipAddress?: string;
}

export interface CommitImportResult {
  batchId: string;
  totalRows: number;
  importedRows: number;
  duplicateRows: number;
  invalidRows: number;
  skippedRows: number;
  status: "COMPLETED" | "PARTIAL" | "FAILED";
}

export async function commitImport(input: CommitImportInput): Promise<CommitImportResult> {
  // Sanitise mapping: only known field keys, only real non-empty column names.
  const mapping = Object.fromEntries(
    IMPORT_FIELD_KEYS.map((key) => {
      const column = input.mapping[key];
      return [key, typeof column === "string" && column.trim() ? column : null];
    }),
  ) as ColumnMapping;

  if (!mapping.companyName) {
    throw badRequest("Map a column to Company Name before importing.");
  }

  const rawEmails = input.rows
    .map((row) => (mapping.email ? row[mapping.email] : null))
    .filter((value): value is string => typeof value === "string" && value.trim() !== "");
  const candidateEmails = Array.from(
    new Set(rawEmails.map((value) => normalizeEmail(value)).filter((value): value is string => Boolean(value))),
  );

  const existing = candidateEmails.length
    ? await prisma.prospect.findMany({
        where: { organizationId: input.organizationId, emailNormalized: { in: candidateEmails } },
        select: { emailNormalized: true },
      })
    : [];
  const existingEmails = new Set(existing.map((row) => row.emailNormalized).filter(Boolean) as string[]);

  const evaluation = evaluateImportRows(input.rows, mapping, { existingEmails });
  const toCreate = evaluation.rows.filter((row) => row.included);

  const fileType = input.fileType || "text/csv";

  const result = await prisma.$transaction(
    async (tx) => {
      const batch = await tx.importBatch.create({
        data: {
          organizationId: input.organizationId,
          userId: input.userId,
          filename: input.filename.slice(0, 255),
          fileType,
          totalRows: evaluation.totalRows,
          importedRows: toCreate.length,
          duplicateRows: evaluation.duplicateRows,
          invalidRows: evaluation.invalidRows,
          status: toCreate.length === 0 ? "FAILED" : evaluation.skippedRows > 0 ? "PARTIAL" : "COMPLETED",
          mapping: mapping as unknown as Prisma.InputJsonValue,
        },
      });

      if (toCreate.length > 0) {
        const people: Array<Record<string, unknown>> = toCreate.map((row) => ({
          organizationId: input.organizationId,
          importBatchId: batch.id,
          createdByUserId: input.userId,
          companyName: row.prospect.companyName,
          contactName: row.prospect.contactName,
          decisionMakerRole: row.prospect.decisionMakerRole,
          email: row.prospect.email,
          emailNormalized: row.prospect.emailNormalized,
          website: row.prospect.website,
          linkedinUrl: row.prospect.linkedinUrl,
          country: row.prospect.country,
          industry: row.prospect.industry,
          companySize: row.prospect.companySize,
          opportunity: row.prospect.opportunity,
          businessEvidence: row.prospect.businessEvidence,
          researchSource: row.prospect.researchSource,
          priority: row.prospect.priority,
          notes: row.prospect.notes,
          customFields: row.prospect.customFields as Prisma.InputJsonValue,
        }));

        // Chunked inserts keep parameter counts well below PostgreSQL limits.
        for (let i = 0; i < people.length; i += 250) {
          const chunk = people.slice(i, i + 250);
          await tx.prospect.createMany({ data: chunk as Prisma.ProspectCreateManyInput[], skipDuplicates: false });
        }
      }

      await logActivity(
        {
          organizationId: input.organizationId,
          userId: input.userId,
          action: "import.completed",
          entityType: "ImportBatch",
          entityId: batch.id,
          description: `Imported ${toCreate.length} of ${evaluation.totalRows} rows from ${input.filename}`,
          metadata: {
            importedRows: toCreate.length,
            duplicateRows: evaluation.duplicateRows,
            invalidRows: evaluation.invalidRows,
            skippedRows: evaluation.skippedRows,
          },
          ipAddress: input.ipAddress,
        },
        tx,
      );

      return batch;
    },
    { timeout: 60_000 },
  );

  return {
    batchId: result.id,
    totalRows: evaluation.totalRows,
    importedRows: toCreate.length,
    duplicateRows: evaluation.duplicateRows,
    invalidRows: evaluation.invalidRows,
    skippedRows: evaluation.skippedRows,
    status: result.status,
  };
}

export function getMappedFieldKeys() {
  return IMPORT_FIELD_KEYS as ImportFieldKey[];
}
