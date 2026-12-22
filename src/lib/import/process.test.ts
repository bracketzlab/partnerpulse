import { describe, expect, it } from "vitest";
import {
  createEmptyMapping,
  csvEscape,
  evaluateImportRows,
  normalizeEmail,
  normalizeImportRow,
  normalizePriority,
  normalizeWebsite,
  suggestMapping,
  toCsv,
  type ColumnMapping,
} from "@/lib/import/process";
import { IMPORT_FIELD_KEYS } from "@/lib/constants";

const headers = ["Company Name", "Contact Name", "Email", "Website", "Industry", "Priority", "Lead Source", "Region"];

function mappingFor(overrides: Partial<ColumnMapping> = {}): ColumnMapping {
  return {
    ...createEmptyMapping(),
    companyName: "Company Name",
    contactName: "Contact Name",
    email: "Email",
    website: "Website",
    industry: "Industry",
    priority: "Priority",
    ...overrides,
  };
}

describe("import normalization", () => {
  it("normalizes common email formats and rejects invalid addresses", () => {
    expect(normalizeEmail("  Person@Example.COM ")).toBe("person@example.com");
    expect(normalizeEmail("mailto:Sales@Example.com")).toBe("sales@example.com");
    expect(normalizeEmail("Person <person@example.com>")).toBe("person@example.com");
    expect(normalizeEmail("not-an-email")).toBeNull();
    expect(normalizeEmail("")).toBeNull();
    expect(normalizeEmail(null)).toBeNull();
  });

  it("normalizes websites with and without schemes", () => {
    expect(normalizeWebsite("example.com")).toBe("https://example.com");
    expect(normalizeWebsite("https://example.com/path")).toBe("https://example.com/path");
    expect(normalizeWebsite("http://example.com")).toBe("http://example.com");
    expect(normalizeWebsite("  ")).toBeNull();
    expect(normalizeWebsite("Unknown")).toBeNull();
  });

  it("normalizes priority labels and flags unrecognised values", () => {
    expect(normalizePriority("High")).toEqual({ priority: "HIGH", recognised: true });
    expect(normalizePriority("1")).toEqual({ priority: "HIGH", recognised: true });
    expect(normalizePriority("low")).toEqual({ priority: "LOW", recognised: true });
    expect(normalizePriority("")).toEqual({ priority: "MEDIUM", recognised: true });
    expect(normalizePriority("URGENT!!!")).toEqual({ priority: "MEDIUM", recognised: false });
  });

  it("suggests mappings and preserves unmapped custom columns", () => {
    const mapping = suggestMapping(headers);
    expect(mapping.companyName).toBe("Company Name");
    expect(mapping.contactName).toBe("Contact Name");
    expect(mapping.email).toBe("Email");
    expect(mapping.priority).toBe("Priority");
    expect(mapping.website).toBe("Website");
    expect(mapping.industry).toBe("Industry");
    expect(mapping.notes).toBeNull();
    expect(Object.keys(mapping).sort()).toEqual([...IMPORT_FIELD_KEYS].sort());

    const row = {
      "Company Name": "Acme Logistics",
      "Contact Name": "Unknown",
      Email: "info@acme.example",
      Website: "acme.example",
      Industry: "Logistics",
      Priority: "high",
      "Lead Source": "Referral",
      Region: "NSW",
    };
    const normalized = normalizeImportRow(row, mappingFor());
    expect(normalized.companyName).toBe("Acme Logistics");
    expect(normalized.contactName).toBeNull();
    expect(normalized.email).toBe("info@acme.example");
    expect(normalized.emailNormalized).toBe("info@acme.example");
    expect(normalized.website).toBe("https://acme.example");
    expect(normalized.priority).toBe("HIGH");
    expect(normalized.customFields).toEqual({ "Lead Source": "Referral", Region: "NSW" });
  });
});

describe("evaluateImportRows", () => {
  it("separates valid, duplicate and invalid rows with warnings", () => {
    const rows = [
      {
        "Company Name": "Acme Logistics",
        "Contact Name": "Sam Taylor",
        Email: "sam@acme.example",
        Website: "acme.example",
        Industry: "Logistics",
        Priority: "High",
        "Lead Source": "Referral",
        Region: "NSW",
      },
      {
        // existing duplicate in the database
        "Company Name": "Beta Transport",
        "Contact Name": "",
        Email: "EXISTING@BETA.EXAMPLE",
        Website: "beta.example",
        Industry: "Transport",
        Priority: "Low",
        "Lead Source": "List",
        Region: "VIC",
      },
      {
        // duplicate within the file
        "Company Name": "Acme Copy",
        "Contact Name": "Sam Taylor",
        Email: "sam@acme.example",
        Website: "acme.example",
        Industry: "Logistics",
        Priority: "High",
        "Lead Source": "List",
        Region: "NSW",
      },
      {
        // invalid email
        "Company Name": "Gamma Dental",
        "Contact Name": "Dr. Lee",
        Email: "not-an-email",
        Website: "gamma.example",
        Industry: "Dental",
        Priority: "Medium",
        "Lead Source": "List",
        Region: "QLD",
      },
      {
        // missing required company name
        "Company Name": "",
        "Contact Name": "Alex",
        Email: "alex@delta.example",
        Website: "",
        Industry: "",
        Priority: "Medium",
        "Lead Source": "List",
        Region: "WA",
      },
      {
        // valid row without contact name, website or industry → warnings only
        "Company Name": "Epsilon Trades",
        "Contact Name": "",
        Email: "",
        Website: "",
        Industry: "",
        Priority: "",
        "Lead Source": "Referral",
        Region: "SA",
      },
    ];

    const result = evaluateImportRows(rows, mappingFor(), {
      existingEmails: new Set(["existing@beta.example"]),
    }, headers);

    expect(result.totalRows).toBe(6);
    expect(result.rows).toHaveLength(6);
    expect(result.existingDuplicateRows).toBe(1);
    expect(result.inFileDuplicateRows).toBe(1);
    expect(result.duplicateRows).toBe(2);
    expect(result.invalidRows).toBe(2);
    expect(result.validRows).toBe(2);
    expect(result.skippedRows).toBe(4);
    expect(result.customColumns).toEqual(["Lead Source", "Region"]);

    // Row 0 valid (existing email check happens via ctx; this email is new)
    expect(result.rows[0].included).toBe(true);
    // Row 1 matches existing email → duplicate, excluded
    expect(result.rows[1].included).toBe(false);
    expect(result.rows[1].rejectionReasons[0]).toMatch(/already exists/);
    // Row 2 duplicates row 0 in the file
    expect(result.rows[2].included).toBe(false);
    expect(result.rows[2].rejectionReasons[0]).toMatch(/Duplicate email within this file/);
    // Row 3 invalid email
    expect(result.rows[3].included).toBe(false);
    expect(result.rows[3].rejectionReasons[0]).toMatch(/not a valid email/);
    // Row 4 missing company name → error
    expect(result.rows[4].included).toBe(false);
    expect(result.rows[4].rejectionReasons.join(" ")).toMatch(/Company name is required/);
    // Row 5 has only warnings and can be imported/researched later
    expect(result.rows[5].included).toBe(true);
    expect(result.rows[5].errors).toBe(0);
    expect(result.rows[5].warnings).toBeGreaterThan(0);
    expect(result.rows[5].issues.map((issue) => issue.field)).toEqual(
      expect.arrayContaining(["email", "website", "industry", "businessEvidence", "contactName", "decisionMakerRole"]),
    );
  });

  it("respects excluded row indexes without counting them as errors", () => {
    const rows = [
      { "Company Name": "First Co", Email: "first@example.com" },
      { "Company Name": "Second Co", Email: "second@example.com" },
    ];
    const result = evaluateImportRows(rows, mappingFor(), { existingEmails: new Set() }, [], new Set([0]));
    expect(result.validRows).toBe(1);
    expect(result.rows[0].included).toBe(false);
    expect(result.rows[0].rejectionReasons).toHaveLength(0);
    expect(result.rows[1].included).toBe(true);
    expect(result.skippedRows).toBe(1);
    expect(result.invalidRows).toBe(0);
    expect(result.duplicateRows).toBe(0);
  });
});

describe("CSV export", () => {
  it("escapes commas, quotes and newlines", () => {
    expect(csvEscape("plain")).toBe("plain");
    expect(csvEscape("hello, world")).toBe('"hello, world"');
    expect(csvEscape('He said "hi"')).toBe('"He said ""hi"""');
    expect(csvEscape("line1\nline2")).toBe('"line1\nline2"');
    expect(csvEscape(null)).toBe("");
  });

  it("builds CSV with a BOM, headers and row ordering", () => {
    const csv = toCsv(["company", "email"], [
      { company: "Acme, Inc", email: "a@example.com" },
      { company: "Beta", email: null },
    ]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("company,email\r\n");
    expect(csv).toContain('"Acme, Inc",a@example.com\r\n');
    expect(csv).toContain("Beta,\r\n");
  });
});
