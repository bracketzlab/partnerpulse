// Client-safe import transformation, mapping, validation and CSV helpers.
// This module is used by both the import wizard and the server commit handler.

import {
  EMAIL_REGEX,
  IMPORT_FIELDS,
  IMPORT_FIELD_KEYS,
  isPlaceholder,
  type ImportFieldKey,
  type ProspectPriority,
} from "@/lib/constants";

export type ImportRow = Record<string, unknown>;
export type ColumnMapping = Record<ImportFieldKey, string | null>;

export interface NormalizedProspect {
  companyName: string;
  contactName: string | null;
  decisionMakerRole: string | null;
  email: string | null;
  emailNormalized: string | null;
  website: string | null;
  linkedinUrl: string | null;
  country: string | null;
  industry: string | null;
  companySize: string | null;
  opportunity: string | null;
  businessEvidence: string | null;
  researchSource: string | null;
  priority: ProspectPriority;
  notes: string | null;
  customFields: Record<string, string>;
}

export type IssueSeverity = "error" | "warning";

export interface RowIssue {
  field: string;
  severity: IssueSeverity;
  message: string;
}

export interface RowValidation {
  rowIndex: number;
  issues: RowIssue[];
  hasErrors: boolean;
}

export function normalizeEmail(value: string | null | undefined): string | null {
  if (!value) return null;
  let email = value.trim().toLowerCase();
  if (email.startsWith("mailto:")) email = email.slice(7);
  const bracketed = email.match(/<([^>]+)>/);
  if (bracketed) email = bracketed[1].trim();
  email = email.replace(/^["'\s]+|["'\s]+$/g, "");
  if (!email) return null;
  return EMAIL_REGEX.test(email) && email.length <= 254 ? email : null;
}

export function extractRawEmail(value: unknown): string | null {
  if (value == null) return null;
  const text = String(value).trim();
  if (!text || isPlaceholder(text)) return null;
  let candidate = text.toLowerCase();
  if (candidate.startsWith("mailto:")) candidate = candidate.slice(7);
  const bracketed = candidate.match(/<([^>]+)>/);
  if (bracketed) candidate = bracketed[1].trim();
  candidate = candidate.replace(/^["'\s]+|["'\s]+$/g, "");
  return candidate || null;
}

export function normalizeHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function normalizeWebsite(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || isPlaceholder(trimmed)) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)) return `https://${trimmed}`;
  return trimmed;
}

export function normalizePriority(value: unknown): { priority: ProspectPriority; recognised: boolean } {
  const text = String(value ?? "").trim().toLowerCase();
  if (!text) return { priority: "MEDIUM", recognised: true };
  if (["high", "h", "1", "p1", "hot", "urgent"].includes(text)) return { priority: "HIGH", recognised: true };
  if (["medium", "med", "m", "2", "p2", "normal"].includes(text)) return { priority: "MEDIUM", recognised: true };
  if (["low", "l", "3", "p3", "cold"].includes(text)) return { priority: "LOW", recognised: true };
  return { priority: "MEDIUM", recognised: false };
}

function cleanText(value: unknown, max = 5000): string | null {
  if (value == null) return null;
  const text = String(value).replace(/\u0000/g, "").trim();
  if (!text) return null;
  return text.slice(0, max);
}

function cleanNullable(value: unknown, { placeholder = true, max = 5000 } = {}): string | null {
  const text = cleanText(value, max);
  if (!text) return null;
  if (placeholder && isPlaceholder(text)) return null;
  return text;
}

export function createEmptyMapping(): ColumnMapping {
  return Object.fromEntries(IMPORT_FIELD_KEYS.map((key) => [key, null])) as ColumnMapping;
}

/**
 * Suggests a mapping from spreadsheet headers to PartnerPulse fields.
 * Exact alias matches win; remaining columns are matched by containment.
 */
export function suggestMapping(headers: string[]): ColumnMapping {
  const mapping = createEmptyMapping();
  const normalizedHeaders = headers.map((header) => ({ header, norm: normalizeHeader(header) }));
  const usedColumns = new Set<string>();

  const fieldDefs = [...IMPORT_FIELDS].sort((a, b) => {
    // Contact Name before Decision Maker Role to avoid "Contact Name" matching "name"
    if (a.key === "contactName") return -1;
    if (b.key === "contactName") return 1;
    return 0;
  });

  for (const pass of ["exact", "contains"] as const) {
    for (const field of IMPORT_FIELDS) {
      if (mapping[field.key]) continue;
      const aliases = [field.label, ...field.aliases].map(normalizeHeader);
      const match = normalizedHeaders.find(({ header, norm }) => {
        if (!norm || usedColumns.has(header)) return false;
        const fieldDef = fieldDefs.find((def) => def.key === field.key);
        const fieldAliases = [field.label, ...(fieldDef?.aliases ?? [])].map(normalizeHeader);
        return pass === "exact"
          ? fieldAliases.includes(norm) || aliases.includes(norm)
          : fieldAliases.some((alias) => alias.length >= 4 && (norm.includes(alias) || alias.includes(norm)));
      });
      if (match) {
        mapping[field.key] = match.header;
        usedColumns.add(match.header);
      }
    }
  }

  // A column mapped to "email" should not double as something else; nothing further needed.
  return mapping;
}

function columnValue(row: ImportRow, column: string | null | undefined): unknown {
  if (!column) return null;
  return row[column];
}

export function normalizeImportRow(row: ImportRow, mapping: ColumnMapping): NormalizedProspect {
  const rawEmail = extractRawEmail(columnValue(row, mapping.email));
  const normalizedEmail = rawEmail && EMAIL_REGEX.test(rawEmail) ? rawEmail : null;

  const mappedColumns = new Set(Object.values(mapping).filter((value): value is string => Boolean(value)));
  const customFields: Record<string, string> = {};
  for (const [key, value] of Object.entries(row)) {
    if (mappedColumns.has(key)) continue;
    const text = cleanText(value, 1000);
    if (text) customFields[key] = text;
  }

  const companyName =
    cleanNullable(columnValue(row, mapping.companyName), { max: 200 }) ??
    customFields["Company"] ??
    customFields["company"] ??
    "";

  return {
    companyName,
    contactName: cleanNullable(columnValue(row, mapping.contactName), { max: 150 }),
    decisionMakerRole: cleanNullable(columnValue(row, mapping.decisionMakerRole), { max: 150 }),
    email: rawEmail,
    emailNormalized: normalizedEmail,
    website: normalizeWebsite(cleanNullable(columnValue(row, mapping.website), { max: 500 })),
    linkedinUrl: cleanNullable(columnValue(row, mapping.linkedinUrl), { max: 500 }),
    country: cleanNullable(columnValue(row, mapping.country), { max: 100 }),
    industry: cleanNullable(columnValue(row, mapping.industry), { max: 100 }),
    companySize: cleanNullable(columnValue(row, mapping.companySize), { max: 60 }),
    opportunity: cleanNullable(columnValue(row, mapping.opportunity), { max: 3000 }),
    businessEvidence: cleanNullable(columnValue(row, mapping.businessEvidence), { max: 5000 }),
    researchSource: cleanNullable(columnValue(row, mapping.researchSource), { max: 300 }),
    priority: normalizePriority(columnValue(row, mapping.priority)).priority,
    notes: cleanNullable(columnValue(row, mapping.notes), { max: 5000 }),
    customFields,
  };
}

export interface ValidationContext {
  existingEmails: Set<string>;
}

export function validateNormalizedRow(
  prospect: NormalizedProspect,
  seenEmails: Map<string, number>,
  ctx: ValidationContext,
): RowIssue[] {
  const issues: RowIssue[] = [];

  if (!prospect.companyName) {
    issues.push({ field: "companyName", severity: "error", message: "Company name is required." });
  } else if (prospect.companyName.length > 200) {
    issues.push({ field: "companyName", severity: "error", message: "Company name is too long (max 200 characters)." });
  }

  if (!prospect.email) {
    issues.push({
      field: "email",
      severity: "warning",
      message: "No email address — you can still research this prospect, but it cannot be contacted until an email is added.",
    });
  } else if (!prospect.emailNormalized) {
    issues.push({ field: "email", severity: "error", message: `“${prospect.email}” is not a valid email address.` });
  } else if (ctx.existingEmails.has(prospect.emailNormalized)) {
    issues.push({
      field: "email",
      severity: "error",
      message: "This email already exists in your prospects. It will be skipped as a duplicate.",
    });
  } else if (seenEmails.has(prospect.emailNormalized)) {
    const firstRow = seenEmails.get(prospect.emailNormalized)!;
    issues.push({
      field: "email",
      severity: "error",
      message: `Duplicate email within this file (same as row ${firstRow + 1}). This row will be skipped.`,
    });
  }

  if (!prospect.website) {
    issues.push({
      field: "website",
      severity: "warning",
      message: "No website — research will rely on supplied evidence, web search (if enabled), or manual review.",
    });
  }
  if (!prospect.industry) {
    issues.push({ field: "industry", severity: "warning", message: "Industry is missing." });
  }
  if (!prospect.country) {
    issues.push({ field: "country", severity: "warning", message: "Country is missing." });
  }
  if (!prospect.businessEvidence && !prospect.opportunity) {
    issues.push({
      field: "businessEvidence",
      severity: "warning",
      message: "No business evidence or opportunity notes — the prospect will likely be flagged for manual review.",
    });
  }
  if (!prospect.contactName) {
    issues.push({
      field: "contactName",
      severity: "warning",
      message: "No contact name — emails will greet the company team instead of guessing a person.",
    });
  }
  if (!prospect.decisionMakerRole) {
    issues.push({ field: "decisionMakerRole", severity: "warning", message: "Decision-maker role is missing." });
  }

  return issues;
}

export interface EvaluatedRow {
  rowIndex: number;
  prospect: NormalizedProspect;
  issues: RowIssue[];
  errors: number;
  warnings: number;
  included: boolean;
  rejectionReasons: string[];
}

export interface ImportEvaluation {
  rows: EvaluatedRow[];
  mappedCount: number;
  totalRows: number;
  validRows: number;
  skippedRows: number;
  duplicateRows: number;
  invalidRows: number;
  errorCount: number;
  warningCount: number;
  existingDuplicateRows: number;
  inFileDuplicateRows: number;
  customColumns: string[];
  unmappedColumns: string[];
}

/**
 * Evaluates every row in file order. Duplicate detection depends on order, so always
 * pass rows in their original order. `excludedRowIndexes` lets reviewers omit valid rows.
 */
export function evaluateImportRows(
  rows: ImportRow[],
  mapping: ColumnMapping,
  ctx: ValidationContext,
  headers: string[] = [],
  excludedRowIndexes: Set<number> = new Set(),
): ImportEvaluation {
  const seen = new Map<string, number>();
  const evaluated: EvaluatedRow[] = [];
  let duplicateRows = 0;
  let invalidRows = 0;
  let existingDuplicateRows = 0;
  let inFileDuplicateRows = 0;
  let validRows = 0;
  let errorCount = 0;
  let warningCount = 0;

  rows.forEach((row, index) => {
    const prospect = normalizeImportRow(row, mapping);
    const issues = validateNormalizedRow(prospect, seen, ctx);

    if (prospect.emailNormalized && !ctx.existingEmails.has(prospect.emailNormalized) && !seen.has(prospect.emailNormalized)) {
      seen.set(prospect.emailNormalized, index);
    }

    const errors = issues.filter((issue) => issue.severity === "error");
    const warnings = issues.filter((issue) => issue.severity === "warning");
    const emailIssue = errors.find((issue) => issue.field === "email");
    let isDuplicate = false;
    let isInvalid = false;

    if (emailIssue) {
      isDuplicate = emailIssue.message.includes("already exists") || emailIssue.message.includes("Duplicate email");
      isInvalid = !isDuplicate;
    }
    if (errors.some((issue) => issue.field === "companyName")) isInvalid = true;

    const hasBlockingError = errors.length > 0;
    const excluded = excludedRowIndexes.has(index);
    if (isDuplicate) duplicateRows += 1;
    else if (isInvalid) invalidRows += 1;
    else if (!hasBlockingError && !excluded) validRows += 1;

    if (emailIssue?.message.includes("already exists")) existingDuplicateRows += 1;
    if (emailIssue?.message.includes("Duplicate email")) inFileDuplicateRows += 1;

    errorCount += errors.length;
    warningCount += warnings.length;

    evaluated.push({
      rowIndex: index,
      prospect,
      issues,
      errors: errors.length,
      warnings: warnings.length,
      included: !hasBlockingError && !excluded,
      rejectionReasons: errors.map((issue) => issue.message),
    });
  });

  const mappedColumns = new Set(Object.values(mapping).filter((value): value is string => Boolean(value)));
  const unmappedColumns = headers.filter((header) => !mappedColumns.has(header));

  return {
    rows: evaluated,
    mappedCount: mappedColumns.size,
    totalRows: rows.length,
    validRows,
    skippedRows: duplicateRows + invalidRows + evaluated.filter((row) => row.included === false && !row.rejectionReasons.length).length,
    duplicateRows,
    invalidRows,
    errorCount,
    warningCount,
    existingDuplicateRows,
    inFileDuplicateRows,
    customColumns: unmappedColumns,
    unmappedColumns,
  };
}

// ── CSV helpers ─────────────────────────────────────────────────────────────

export function csvEscape(value: unknown): string {
  if (value == null) return "";
  const text = String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(headers: string[], rows: Array<Record<string, unknown> | unknown[]>): string {
  const lines = [headers.map(csvEscape).join(",")];
  for (const row of rows) {
    if (Array.isArray(row)) lines.push(row.map(csvEscape).join(","));
    else lines.push(headers.map((header) => csvEscape(row[header])).join(","));
  }
  // BOM helps Excel open UTF-8 correctly.
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
