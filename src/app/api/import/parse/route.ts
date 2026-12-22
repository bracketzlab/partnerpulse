import type { NextRequest } from "next/server";
import { apiError, jsonOk, requireApiUser } from "@/lib/api";
import { enforceRateLimit } from "@/lib/rate-limit";
import { MAX_IMPORT_FILE_BYTES } from "@/lib/constants";
import { badRequest } from "@/lib/errors";
import { getFileExtension, parseSpreadsheet } from "@/lib/import/parse";
import { extractRawEmail, normalizeEmail, suggestMapping } from "@/lib/import/process";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    await enforceRateLimit(`user:${session.user.id}:import:parse`, 30, 10 * 60);

    const form = await req.formData().catch(() => {
      throw badRequest("Upload a file using multipart form data.");
    });
    const file = form.get("file");
    if (!(file instanceof File)) throw badRequest("Choose an .xlsx, .xls or .csv file to upload.");
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      throw badRequest("File is too large. The maximum size is 10 MB (up to 2,000 rows).");
    }
    const extension = getFileExtension(file.name);
    if (![".xlsx", ".xls", ".csv"].includes(extension)) {
      throw badRequest("Unsupported file type. Upload an .xlsx, .xls or .csv file.");
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const parsed = parseSpreadsheet(buffer, file.name);
    const suggestedMapping = suggestMapping(parsed.headers);

    const emailColumn = suggestedMapping.email;
    const candidates = new Set<string>();
    if (emailColumn) {
      for (const row of parsed.rows) {
        const raw = extractRawEmail(row[emailColumn]);
        const normalized = raw ? normalizeEmail(raw) : null;
        if (normalized) candidates.add(normalized);
      }
    }
    const existing = candidates.size
      ? await prisma.prospect.findMany({
          where: { organizationId: session.user.organizationId, emailNormalized: { in: Array.from(candidates) } },
          select: { emailNormalized: true },
        })
      : [];

    const mimeByExtension: Record<string, string> = {
      ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      ".xls": "application/vnd.ms-excel",
      ".csv": "text/csv",
    };

    return jsonOk({
      filename: file.name,
      size: file.size,
      fileType: mimeByExtension[extension] || "application/octet-stream",
      sheetName: parsed.sheetName,
      sheetNames: parsed.sheetNames,
      headers: parsed.headers,
      rows: parsed.rows,
      totalRows: parsed.totalDataRows,
      suggestedMapping,
      existingEmails: existing.map((row) => row.emailNormalized).filter(Boolean),
    });
  } catch (error) {
    return apiError(error, req);
  }
}
