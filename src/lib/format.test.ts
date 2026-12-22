import { describe, expect, it } from "vitest";
import { formatBytes, formatNumber, formatPercent, percent, toDate } from "@/lib/format";
import { clamp, initials, titleCase, truncate } from "@/lib/utils";
import {
  ACCOUNT_LIMIT_GUARDRAILS,
  EMAIL_STYLES,
  IMPORT_FIELDS,
  PROSPECT_STATUS_LABELS,
  emailStyleLabel,
} from "@/lib/constants";

describe("format helpers", () => {
  it("formats numbers and percentages safely", () => {
    expect(formatNumber(1234567)).toBe("1,234,567");
    expect(formatNumber(null)).toBe("0");
    expect(formatNumber(Number.NaN)).toBe("0");
    expect(formatPercent(12.345)).toBe("12.3%");
    expect(formatPercent(50, 0)).toBe("50%");
    expect(formatPercent(Number.POSITIVE_INFINITY)).toBe("0%");
    expect(percent(1, 4)).toBe(25);
    expect(percent(1, 0)).toBe(0);
  });

  it("formats byte sizes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
  });

  it("parses dates and returns null for invalid input", () => {
    expect(toDate(null)).toBeNull();
    expect(toDate("not a date")).toBeNull();
    const parsed = toDate("2026-01-02T03:04:05.000Z");
    expect(parsed?.toISOString()).toBe("2026-01-02T03:04:05.000Z");
  });
});

describe("utility helpers", () => {
  it("clamps values to a range", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(99, 0, 10)).toBe(10);
  });

  it("truncates long text with an ellipsis", () => {
    expect(truncate("short", 10)).toBe("short");
    expect(truncate("a long sentence that needs cutting", 12)).toBe("a long sent…");
    expect(truncate("a long sentence that needs cutting", 12).length).toBeLessThanOrEqual(12);
  });

  it("derives initials and title case labels", () => {
    expect(initials("Aman Sultan Baig")).toBe("AS");
    expect(initials("priya")).toBe("P");
    expect(titleCase("NEEDS_REATTENTION")).toBe("Needs Reattention");
    expect(titleCase("professional-direct")).toBe("Professional Direct");
  });
});

describe("shared constants", () => {
  it("defines three distinct email tones", () => {
    expect(EMAIL_STYLES.map((style) => style.value)).toEqual([
      "PROFESSIONAL_DIRECT",
      "CONSULTATIVE",
      "SHORT_CONVERSATIONAL",
    ]);
    expect(emailStyleLabel("CONSULTATIVE")).toBe("Consultative & relationship-focused");
    expect(emailStyleLabel("UNKNOWN")).toBe("UNKNOWN");
  });

  it("keeps conservative provider guardrails with hourly below daily", () => {
    for (const guardrail of Object.values(ACCOUNT_LIMIT_GUARDRAILS)) {
      expect(guardrail.defaultDaily).toBeLessThanOrEqual(guardrail.maxDaily);
      expect(guardrail.defaultHourly).toBeLessThanOrEqual(guardrail.maxHourly);
      expect(guardrail.defaultHourly).toBeLessThanOrEqual(guardrail.defaultDaily);
      expect(guardrail.defaultIntervalSeconds).toBeGreaterThanOrEqual(guardrail.minIntervalSeconds);
    }
    expect(ACCOUNT_LIMIT_GUARDRAILS.GMAIL.maxDaily).toBeLessThanOrEqual(500);
    expect(ACCOUNT_LIMIT_GUARDRAILS.RESEND.maxDaily).toBeLessThanOrEqual(500);
  });

  it("has labels for every prospect status", () => {
    for (const status of [
      "NEW",
      "RESEARCH_PENDING",
      "RESEARCHED",
      "NEEDS_REVIEW",
      "READY",
      "CONTACTED",
      "REPLIED",
      "UNSUBSCRIBED",
      "BOUNCED",
      "ARCHIVED",
    ] as const) {
      expect(PROSPECT_STATUS_LABELS[status]).toBeTruthy();
    }
  });

  it("includes core import fields exactly once", () => {
    const keys = IMPORT_FIELDS.map((field) => field.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(expect.arrayContaining(["companyName", "contactName", "email", "website", "priority"]));
    expect(IMPORT_FIELDS.find((field) => field.key === "companyName")?.required).toBe(true);
  });
});
