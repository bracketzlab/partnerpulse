import "server-only";
import * as XLSX from "xlsx";
import { AppError, badRequest } from "@/lib/errors";
import { MAX_IMPORT_ROWS } from "@/lib/constants";

export interface ParsedSpreadsheet {
  headers: string[];
  rows: Array<Record<string, string>>;
  sheetName: string;
  sheetNames: string[];
  totalDataRows: number;
}

const SUPPORTED_EXTENSIONS = [".xlsx", ".xls", ".csv"];

export function getFileExtension(filename: string): string {
  const index = filename.lastIndexOf(".");
  return index >= 0 ? filename.slice(index).toLowerCase() : "";
}

function uniqueHeaders(rawHeaders: unknown[], columnCount: number): string[] {
  const headers: string[] = [];
  const counts = new Map<string, number>();
  for (let i = 0; i < columnCount; i += 1) {
    const label = String(rawHeaders[i] ?? "").replace(/\u0000/g, "").trim();
    const base = label || `Column ${i + 1}`;
    const seen = counts.get(base) ?? 0;
    counts.set(base, seen + 1);
    headers.push(seen === 0 ? base : `${base} (${seen + 1})`);
  }
  return headers;
}

/**
 * Parses the first non-empty sheet of an .xlsx, .xls or .csv workbook into
 * string rows. Caps rows/columns/cell sizes to keep memory bounded.
 */
export function parseSpreadsheet(buffer: Buffer, filename: string): ParsedSpreadsheet {
  const extension = getFileExtension(filename);
  if (!SUPPORTED_EXTENSIONS.includes(extension)) {
    throw badRequest("Unsupported file type. Upload an .xlsx, .xls or .csv file.");
  }
  if (buffer.length === 0) throw badRequest("The uploaded file is empty.");

  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, {
      type: "buffer",
      dense: true,
      cellDates: false,
      cellFormula: false,
      cellHTML: false,
      cellStyles: false,
      sheetRows: MAX_IMPORT_ROWS + 2, // +1 header, +1 to detect overflow
    });
  } catch {
    throw badRequest("We could not read this file. Make sure it is a valid .xlsx, .xls or .csv file.");
  }

  if (!workbook.SheetNames.length) throw badRequest("The workbook does not contain any sheets.");

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: "",
      raw: false,
      blankrows: false,
    });

    if (!matrix.length) continue;

    const rawHeaderRow = (matrix[0] as unknown[]).map((cell) => String(cell ?? "").trim());
    // Drop trailing empty header columns (common in Excel files).
    let columnCount = rawHeaderRow.length;
    while (columnCount > 0 && rawHeaderRow[columnCount - 1] === "") columnCount -= 1;
    if (columnCount === 0) continue;
    if (columnCount > 150) throw badRequest("This file has more than 150 columns. Split it into smaller files.");
    if (rawHeaderRow.slice(0, columnCount).every((cell) => !cell)) continue;

    const headers = uniqueHeaders(rawHeaderRow, columnCount);
    const dataRows = matrix.slice(1);
    if (dataRows.length > MAX_IMPORT_ROWS) {
      throw new AppError(
        413,
        "IMPORT_TOO_LARGE",
        `This file contains more than ${MAX_IMPORT_ROWS.toLocaleString()} data rows. Split it into smaller files and import again.`,
      );
    }

    const rows: Array<Record<string, string>> = [];
    for (const rawRow of dataRows) {
      const cells = rawRow as unknown[];
      const row: Record<string, string> = {};
      let hasContent = false;
      for (let i = 0; i < headers.length; i += 1) {
        const value = String(cells[i] ?? "").replace(/\u0000/g, "").slice(0, 10000);
        if (value.trim() !== "") hasContent = true;
        row[headers[i]] = value;
      }
      if (hasContent) rows.push(row);
    }

    if (!rows.length) throw badRequest("No data rows were found below the header row.");

    return {
      headers,
      rows,
      sheetName,
      sheetNames: workbook.SheetNames,
      totalDataRows: rows.length,
    };
  }

  throw badRequest("No readable data was found in this workbook.");
}
