"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Pencil,
  RotateCcw,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  IMPORT_FIELDS,
  IMPORT_FIELD_KEYS,
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_ROWS,
  type ImportFieldKey,
} from "@/lib/constants";
import {
  createEmptyMapping,
  evaluateImportRows,
  suggestMapping,
  type ColumnMapping,
  type ImportRow,
} from "@/lib/import/process";
import { apiFetch, errorMessage } from "@/lib/client-api";
import { formatBytes } from "@/lib/format";

interface ParsedFile {
  filename: string;
  size: number;
  fileType: string;
  sheetName?: string;
  headers: string[];
  rows: ImportRow[];
  totalRows: number;
  suggestedMapping: ColumnMapping;
  existingEmails: string[];
}

interface CommitResult {
  batchId: string;
  totalRows: number;
  importedRows: number;
  duplicateRows: number;
  invalidRows: number;
  skippedRows: number;
  status: "COMPLETED" | "PARTIAL" | "FAILED";
}

type Step = "upload" | "map" | "preview" | "done";

const FIELD_KEY_SET = new Set<string>(IMPORT_FIELD_KEYS);

function emptyMapping(): ColumnMapping {
  return createEmptyMapping();
}

export function ImportWizard() {
  const [step, setStep] = useState<Step>("upload");
  const [parsed, setParsed] = useState<ParsedFile | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>(emptyMapping());
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [excluded, setExcluded] = useState<Set<number>>(new Set());
  const [uploading, setUploading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [commitResult, setCommitResult] = useState<CommitResult | null>(null);
  const [showAllRows, setShowAllRows] = useState(false);

  const evaluation = useMemo(() => {
    if (!parsed) return null;
    const existingEmails = new Set(parsed.existingEmails);
    const typedMapping = Object.fromEntries(
      IMPORT_FIELD_KEYS.map((key) => [key, mapping[key] || null]),
    ) as ColumnMapping;
    return evaluateImportRows(rows, typedMapping, { existingEmails }, parsed.headers, excluded);
  }, [parsed, mapping, rows, excluded]);

  async function onFileSelected(file: File | null) {
    if (!file) return;
    setError(null);
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      setError("File is too large. The maximum size is 10 MB.");
      return;
    }
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      setError("Unsupported file type. Upload an .xlsx, .xls or .csv file.");
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const response = await fetch("/api/import/parse", { method: "POST", body: form, credentials: "same-origin" });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          payload && typeof payload === "object" && payload.error && typeof payload.error === "object" && "message" in payload.error
            ? String((payload.error as { message: unknown }).message)
            : "Could not read this file. Check that it is a valid spreadsheet and try again.";
        throw new Error(message);
      }
      const data = payload as ParsedFile & { totalRows?: number };
      const parsedFile: ParsedFile = {
        ...data,
        rows: Array.isArray(data.rows) ? data.rows : [],
        totalRows: data.totalRows ?? data.rows?.length ?? 0,
      };
      if (parsedFile.rows.length > MAX_IMPORT_ROWS) {
        throw new Error(`This file has ${parsedFile.rows.length.toLocaleString()} rows. The limit is ${MAX_IMPORT_ROWS.toLocaleString()} rows per import.`);
      }
      if (parsedFile.rows.length === 0) {
        throw new Error("No data rows were found under the header row in this file.");
      }
      setParsed(parsedFile);
      setRows(parsedFile.rows);
      setExcluded(new Set());
      const suggested = emptyMapping();
      for (const key of IMPORT_FIELD_KEYS) {
        const value = parsedFile.suggestedMapping?.[key];
        suggested[key] = typeof value === "string" && parsedFile.headers.includes(value) ? value : null;
      }
      setMapping(suggested);
      setCommitResult(null);
      setStep("map");
    } catch (err) {
      setError(errorMessage(err, "Could not upload this file. Please try again."));
    } finally {
      setUploading(false);
    }
  }

  function resetAll() {
    setStep("upload");
    setParsed(null);
    setMapping(emptyMapping());
    setRows([]);
    setExcluded(new Set());
    setEditingIndex(null);
    setCommitResult(null);
    setError(null);
    setShowAllRows(false);
  }

  function toggleExcluded(index: number) {
    setExcluded((previous) => {
      const next = new Set(previous);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  function updateRowField(index: number, header: string, value: string) {
    setRows((previous) => previous.map((row, rowIndex) => (rowIndex === index ? { ...row, [header]: value } : row)));
  }

  function mappedColumnsList(): Array<{ key: ImportFieldKey; column: string }> {
    return IMPORT_FIELDS.flatMap((field) =>
      mapping[field.key] ? [{ key: field.key, column: mapping[field.key] as string }] : [],
    );
  }

  async function commit() {
    if (!parsed || !evaluation) return;
    const included = evaluation.rows.filter((row) => row.included).map((row) => rows[row.rowIndex]);
    if (!included.length) {
      toast.error("There are no valid rows selected to import.");
      return;
    }
    setCommitting(true);
    setError(null);
    try {
      const typedMapping = Object.fromEntries(
        IMPORT_FIELD_KEYS.map((key) => [key, mapping[key] || null]),
      ) as Record<string, string | null>;
      const result = await apiFetch<{ result: CommitResult }>("/api/import/commit", {
        method: "POST",
        body: JSON.stringify({
          filename: parsed.filename,
          fileType: parsed.fileType,
          mapping: typedMapping,
          rows: included,
        }),
      });
      setCommitResult(result.result);
      setStep("done");
      toast.success(`Imported ${result.result.importedRows} prospect${result.result.importedRows === 1 ? "" : "s"}`);
    } catch (err) {
      setError(errorMessage(err, "Import failed. Please try again."));
    } finally {
      setCommitting(false);
    }
  }

  const duplicateMappedColumns = useMemo(() => {
    const counts = new Map<string, string[]>();
    for (const field of IMPORT_FIELDS) {
      const column = mapping[field.key];
      if (!column) continue;
      counts.set(column, [...(counts.get(column) ?? []), field.label]);
    }
    return Array.from(counts.entries()).filter(([, fields]) => fields.length > 1);
  }, [mapping]);

  const editingRow = editingIndex !== null ? rows[editingIndex] : null;

  return (
    <div className="space-y-5">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-2 rounded-2xl border border-sage-200/80 bg-white px-4 py-3 text-xs shadow-card">
        {[
          { key: "upload", label: "Upload file" },
          { key: "map", label: "Map columns" },
          { key: "preview", label: "Review & import" },
          { key: "done", label: "Done" },
        ].map((item, index, list) => {
          const order = ["upload", "map", "preview", "done"];
          const activeIndex = order.indexOf(step);
          const state = index === activeIndex ? "current" : index < activeIndex ? "complete" : "upcoming";
          return (
            <li key={item.key} className="flex items-center gap-2">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-semibold transition ${
                  state === "current"
                    ? "bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-[0_6px_14px_-6px_rgba(17,184,156,0.9)] ring-1 ring-white/20"
                    : state === "complete"
                      ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                      : "bg-sage-100 text-sage-400 ring-1 ring-sage-200/70"
                }`}
              >
                {index + 1}
              </span>
              <span className={state === "current" ? "font-semibold text-navy-950" : state === "complete" ? "font-medium text-emerald-800" : "text-sage-400"}>
                {item.label}
              </span>
              {index < list.length - 1 ? <span className={`h-px w-6 sm:w-10 ${index < activeIndex ? "bg-emerald-300" : "bg-sage-200"}`} /> : null}
            </li>
          );
        })}
      </ol>

      {error ? (
        <div role="alert" className="flex items-start justify-between gap-3 rounded-2xl border border-rose-200/80 bg-rose-50/80 px-4 py-3 text-sm text-rose-800">
          <span className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss error" className="text-rose-500 hover:text-rose-800">
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {step === "upload" ? (
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100"><FileSpreadsheet className="h-3.5 w-3.5" /></span> Upload your prospect file
              </CardTitle>
              <CardDescription>
                Excel (.xlsx, .xls) or CSV up to 10 MB and {MAX_IMPORT_ROWS.toLocaleString()} rows. The first row should contain column headers.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <label
                htmlFor="import-file"
                className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition duration-200 ${
                  uploading ? "border-emerald-300 bg-emerald-50/50" : "border-sage-200 bg-gradient-to-b from-sage-50/80 to-white hover:border-emerald-300 hover:bg-emerald-50/40"
                }`}
              >
                <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-[0_12px_26px_-12px_rgba(17,184,156,0.9)] ring-1 ring-white/25">
                  <Upload className="h-5 w-5" />
                </span>
                <span className="text-sm font-semibold text-navy-950">
                  {uploading ? "Reading your file…" : "Choose a spreadsheet or drop it here"}
                </span>
                <span className="mt-1 text-xs text-sage-500">.xlsx, .xls or .csv · up to 10 MB</span>
                <input
                  id="import-file"
                  type="file"
                  accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                  className="sr-only"
                  disabled={uploading}
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;
                    void onFileSelected(file);
                    event.target.value = "";
                  }}
                />
              </label>
              {uploading ? (
                <p className="mt-3 text-center text-xs text-emerald-700">Parsing rows and checking for duplicates…</p>
              ) : null}
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>What happens next</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm text-sage-600">
                <p className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  Columns are auto-mapped to company, contact, email, website, industry and more — you can adjust every mapping.
                </p>
                <p className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  Duplicate emails are detected in the file and against existing prospects. Missing fields are flagged as warnings, not blockers.
                </p>
                <p className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  Unmapped columns are preserved as custom fields on each prospect.
                </p>
                <p className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  Review, edit or exclude any row before anything is saved to the database.
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Need a starting point?</CardTitle>
                <CardDescription>Download a CSV template with every recognised column, including a custom column example.</CardDescription>
              </CardHeader>
              <CardContent>
                <Button asChild variant="outline" size="sm">
                  <a href="/api/import/template">
                    <Download className="mr-1.5 h-4 w-4" /> Download import template
                  </a>
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}

      {step === "map" && parsed ? (
        <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
              <div>
                <CardTitle>Map your columns</CardTitle>
                <CardDescription>
                  {parsed.filename} · {parsed.rows.length.toLocaleString()} data row{parsed.rows.length === 1 ? "" : "s"}
                  {parsed.sheetName ? ` · sheet “${parsed.sheetName}”` : ""} · {formatBytes(parsed.size)}
                </CardDescription>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setMapping(parsed.suggestedMapping)}>
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reset auto-map
              </Button>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {IMPORT_FIELDS.map((field) => {
                  const current = mapping[field.key];
                  return (
                    <div key={field.key} className="grid gap-2 rounded-xl border border-sage-200/70 bg-white p-3 transition hover:border-emerald-200 sm:grid-cols-[220px_1fr] sm:items-center">
                      <div>
                        <Label htmlFor={`map-${field.key}`} className="flex items-center gap-1.5">
                          {field.label}
                          {field.required ? <span className="text-rose-600">*</span> : null}
                        </Label>
                        <p className="mt-1 text-[11px] leading-snug text-sage-500">{field.description}</p>
                      </div>
                      <select
                        id={`map-${field.key}`}
                        value={current || ""}
                        onChange={(event) =>
                          setMapping((previous) => ({ ...previous, [field.key]: event.target.value || null }))
                        }
                        className="h-9 w-full rounded-xl border border-sage-200 bg-white px-2.5 text-sm text-navy-950 shadow-[inset_0_1px_2px_rgba(10,22,38,0.03)] transition hover:border-sage-300 focus-visible:border-emerald-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/10"
                      >
                        <option value="">— Not mapped —</option>
                        {parsed.headers.map((header) => (
                          <option key={header} value={header}>
                            {header}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>

              {!mapping.companyName ? (
                <p className="mt-4 rounded-xl border border-amber-200/80 bg-amber-50/80 px-3 py-2 text-xs text-amber-800">
                  <strong>Company Name is required.</strong> Map a column containing the company name to continue.
                </p>
              ) : null}
              {duplicateMappedColumns.length > 0 ? (
                <div className="mt-3 rounded-xl border border-amber-200/80 bg-amber-50/80 px-3 py-2 text-xs leading-relaxed text-amber-800">
                  {duplicateMappedColumns.map(([column, fields]) => (
                    <p key={column}>
                      Column “{column}” is mapped to multiple fields: {fields.join(", ")}. That is allowed, but double-check it is intended.
                    </p>
                  ))}
                </div>
              ) : null}

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                <Button variant="outline" onClick={resetAll}>
                  <ArrowLeft className="mr-1.5 h-4 w-4" /> Choose another file
                </Button>
                <Button
                  onClick={() => setStep("preview")}
                  disabled={!mapping.companyName}
                >
                  Preview rows <ArrowRight className="ml-1.5 h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Columns in your file</CardTitle>
                <CardDescription>{parsed.headers.length} columns detected</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-1.5">
                  {parsed.headers.map((header) => {
                    const used = Object.values(mapping).includes(header);
                    return (
                      <span
                        key={header}
                        className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                          used ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200" : "bg-sage-100 text-sage-600"
                        }`}
                      >
                        {header}
                        {!used ? <span className="ml-1 text-sage-400">· custom field</span> : null}
                      </span>
                    );
                  })}
                </div>
                <p className="mt-3 text-[11px] leading-relaxed text-sage-500">
                  Unmapped columns are not discarded — each is stored in the prospect’s custom fields with its original header.
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Sample data</CardTitle>
                <CardDescription>First 5 rows from your file</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto rounded-xl border border-sage-200/60">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-sage-50 text-[10px] uppercase tracking-wide text-sage-500">
                      <tr>
                        {parsed.headers.slice(0, 5).map((header) => (
                          <th key={header} className="whitespace-nowrap px-2.5 py-2 font-semibold">
                            {header}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sage-100">
                      {parsed.rows.slice(0, 5).map((row, index) => (
                        <tr key={index}>
                          {parsed.headers.slice(0, 5).map((header) => (
                            <td key={header} className="max-w-[140px] truncate px-2.5 py-1.5 text-sage-600">
                              {row[header] == null ? "" : String(row[header])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}

      {step === "preview" && parsed && evaluation ? (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            {[
              { label: "Rows in file", value: evaluation.totalRows, tone: "text-navy-950" },
              { label: "Ready to import", value: evaluation.validRows, tone: "text-emerald-700" },
              { label: "Duplicates skipped", value: evaluation.duplicateRows, tone: "text-amber-700", hint: `${evaluation.existingDuplicateRows} existing · ${evaluation.inFileDuplicateRows} in file` },
              { label: "Invalid rows", value: evaluation.invalidRows, tone: "text-rose-700" },
              { label: "Warnings", value: evaluation.warningCount, tone: "text-amber-700", hint: "Missing optional fields" },
              { label: "Custom columns", value: evaluation.customColumns.length, tone: "text-navy-950", hint: "Preserved on every row" },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl border border-sage-200/80 bg-gradient-to-b from-white to-sage-50/50 p-3.5 shadow-card">
                <p className="text-[11px] font-medium uppercase tracking-wide text-sage-500">{item.label}</p>
                <p className={`mt-1 text-2xl font-semibold tabular-nums ${item.tone}`}>{item.value}</p>
                {item.hint ? <p className="mt-0.5 text-[11px] text-sage-400">{item.hint}</p> : null}
              </div>
            ))}
          </div>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
              <div>
                <CardTitle>Review rows before importing</CardTitle>
                <CardDescription>
                  Rows with errors (missing company name or malformed email) are excluded automatically. You can edit any row or
                  untick valid rows you do not want to import.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setStep("map")} disabled={committing}>
                  <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to mapping
                </Button>
                <Button size="sm" onClick={commit} loading={committing} disabled={evaluation.validRows === 0}>
                  Import {evaluation.validRows} row{evaluation.validRows === 1 ? "" : "s"}
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {evaluation.validRows === 0 ? (
                <div className="mb-4 rounded-xl border border-amber-200/80 bg-amber-50/80 px-3.5 py-2.5 text-sm text-amber-900">
                  No rows are ready to import. Check the issues below — you may need to edit rows, remap columns, or review the file.
                </div>
              ) : null}
              <div className="overflow-hidden rounded-2xl border border-sage-200/80 shadow-card">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-9">Use</TableHead>
                      <TableHead className="w-10">#</TableHead>
                      <TableHead>Company</TableHead>
                      <TableHead>Contact</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Industry / Country</TableHead>
                      <TableHead>Validation</TableHead>
                      <TableHead className="text-right">Edit</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(showAllRows ? evaluation.rows : evaluation.rows.slice(0, 150)).map((row) => {
                      const p = row.prospect;
                      const hasErrors = row.errors > 0;
                      return (
                        <TableRow key={row.rowIndex} className={!row.included && !hasErrors ? "opacity-60" : undefined}>
                          <TableCell>
                            <Checkbox
                              checked={row.included}
                              disabled={hasErrors}
                              onChange={() => toggleExcluded(row.rowIndex)}
                              aria-label={`Include row ${row.rowIndex + 1}`}
                            />
                          </TableCell>
                          <TableCell className="text-xs tabular-nums text-sage-400">{row.rowIndex + 1}</TableCell>
                          <TableCell>
                            <p className="font-medium text-navy-950">{p.companyName || <span className="text-rose-600">Missing company name</span>}</p>
                            {p.website ? <p className="max-w-[180px] truncate text-[11px] text-sage-400">{p.website}</p> : null}
                          </TableCell>
                          <TableCell>
                            <p className="text-sm">{p.contactName || <span className="text-sage-400">—</span>}</p>
                            {p.decisionMakerRole ? <p className="text-[11px] text-sage-400">{p.decisionMakerRole}</p> : null}
                          </TableCell>
                          <TableCell>
                            {p.email ? (
                              <span className="text-sm">{p.email}</span>
                            ) : (
                              <span className="text-xs text-amber-700">No email yet</span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-sage-500">
                            {[p.industry, p.country].filter(Boolean).join(" · ") || "—"}
                          </TableCell>
                          <TableCell>
                            <div className="max-w-[260px] space-y-1">
                              {row.issues.length === 0 ? (
                                <span className="text-[11px] font-medium text-emerald-700">Ready</span>
                              ) : (
                                row.issues.map((issue, index) => (
                                  <p
                                    key={index}
                                    className={`text-[11px] leading-snug ${
                                      issue.severity === "error" ? "text-rose-700" : "text-amber-700"
                                    }`}
                                  >
                                    {issue.severity === "error" ? "Error: " : "Warning: "}
                                    {issue.message}
                                  </p>
                                ))
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => setEditingIndex(row.rowIndex)}>
                              <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              {evaluation.rows.length > 150 && !showAllRows ? (
                <div className="mt-3 text-center">
                  <Button variant="outline" size="sm" onClick={() => setShowAllRows(true)}>
                    Show all {evaluation.rows.length.toLocaleString()} rows
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="ghost" onClick={resetAll} disabled={committing}>
              Start over
            </Button>
            <Button onClick={commit} loading={committing} disabled={evaluation.validRows === 0}>
              Import {evaluation.validRows} row{evaluation.validRows === 1 ? "" : "s"}
            </Button>
          </div>
        </div>
      ) : null}

      {step === "done" && commitResult ? (
        <Card className="mx-auto max-w-2xl">
          <CardHeader className="items-center text-center">
            <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-[0_14px_30px_-14px_rgba(17,184,156,0.95)] ring-1 ring-white/25">
              <CheckCircle2 className="h-6 w-6" />
            </span>
            <CardTitle className="text-xl">
              {commitResult.importedRows > 0 ? "Import complete" : "Nothing was imported"}
            </CardTitle>
            <CardDescription>
              {commitResult.importedRows > 0
                ? `${commitResult.importedRows} prospect${commitResult.importedRows === 1 ? " was" : "s were"} saved from ${parsed?.filename}.`
                : "No valid rows were imported from this file. Check the file and try again."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Imported", value: commitResult.importedRows, tone: "text-emerald-700" },
                { label: "Duplicates skipped", value: commitResult.duplicateRows, tone: "text-amber-700" },
                { label: "Invalid skipped", value: commitResult.invalidRows, tone: "text-rose-700" },
                { label: "Total rows", value: commitResult.totalRows, tone: "text-navy-950" },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-sage-200/60 bg-gradient-to-b from-sage-50/90 to-white p-3.5 text-center">
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-sage-500">{item.label}</dt>
                  <dd className={`mt-1 text-xl font-semibold tabular-nums ${item.tone}`}>{item.value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 rounded-xl border border-sage-200/60 bg-sage-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-sage-600">
              Prospects start with status <strong>New</strong> and no emails are sent automatically. Next, run AI research on them,
              then generate emails for review and approval.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Button asChild>
                <Link href="/prospects">View prospects</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/ai-research">Run AI research</Link>
              </Button>
              <Button variant="ghost" onClick={resetAll}>
                Import another file
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {editingRow && editingIndex !== null && parsed ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/55 p-4 backdrop-blur-sm animate-in fade-in-0">
          <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-sage-200/80 bg-white p-6 shadow-elevated scrollbar-thin">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-navy-950">Edit row {editingIndex + 1}</h3>
                <p className="text-sm text-sage-500">
                  Edits apply to this import only. Blank optional fields are fine — missing details are stored as warnings.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingIndex(null)}
                className="rounded-md p-1.5 text-sage-400 hover:bg-sage-100 hover:text-sage-700"
                aria-label="Close row editor"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              {parsed.headers.map((header) => {
                const mappedField = IMPORT_FIELDS.find((field) => mapping[field.key] === header);
                const value = editingRow[header];
                const text = value == null ? "" : String(value);
                const isLong = text.length > 70 || header.toLowerCase().includes("note") || header.toLowerCase().includes("evidence");
                return (
                  <div key={header} className="space-y-1.5">
                    <Label htmlFor={`edit-row-${header}`} className="flex flex-wrap items-center gap-1.5">
                      {header}
                      {mappedField ? <span className="text-[11px] font-normal text-emerald-700">→ {mappedField.label}</span> : <span className="text-[11px] font-normal text-sage-400">custom field</span>}
                    </Label>
                    {isLong ? (
                      <Textarea
                        id={`edit-row-${header}`}
                        value={text}
                        rows={2}
                        onChange={(event) => updateRowField(editingIndex, header, event.target.value)}
                      />
                    ) : (
                      <Input
                        id={`edit-row-${header}`}
                        value={text}
                        onChange={(event) => updateRowField(editingIndex, header, event.target.value)}
                      />
                    )}
                  </div>
                );
              })}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditingIndex(null)}>
                Done editing
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Mapping guard: if the file was parsed but mapping got reset later, keep the type check happy. */}
      {FIELD_KEY_SET.size === 0 ? null : null}
    </div>
  );
}
