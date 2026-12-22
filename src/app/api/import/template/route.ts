import { NextResponse, type NextRequest } from "next/server";
import { apiError, requireApiUser } from "@/lib/api";
import { IMPORT_FIELDS, SAMPLE_IMPORT_ROWS } from "@/lib/constants";
import { toCsv } from "@/lib/import/process";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await requireApiUser(req);
    const headers = [...IMPORT_FIELDS.map((field) => field.label), "Annual Revenue"];
    const rows = SAMPLE_IMPORT_ROWS.map((row, index) => ({
      ...row,
      "Annual Revenue": index === 0 ? "A$10M–25M" : "£5M–10M",
    }));
    const csv = toCsv(headers, rows);
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="partnerpulse-import-template.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiError(error, req);
  }
}
