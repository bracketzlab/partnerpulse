import { z } from "zod";
import {
  MAX_BULK_DRAFT_GENERATION,
  MAX_BULK_RESEARCH,
  MAX_IMPORT_ROWS,
} from "@/lib/constants";

const emptyToNull = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? null : value;

const nullableText = (max: number) =>
  z
    .preprocess(emptyToNull, z.string().trim().max(max, `Must be ${max} characters or fewer`).nullable().optional())
    .transform((value) => value ?? null);

const nullableEmail = z
  .preprocess(
    emptyToNull,
    z.string().trim().toLowerCase().email("Enter a valid email address").max(254).nullable().optional(),
  )
  .transform((value) => value ?? null);

const optionalUrl = z
  .preprocess(
    emptyToNull,
    z.string().trim().max(500).url("Enter a valid URL, including https://").nullable().optional(),
  )
  .transform((value) => value ?? null);

// ── Auth ────────────────────────────────────────────────────────────────────

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(254),
  password: z.string().min(1, "Password is required").max(200),
});

// ── Prospects ───────────────────────────────────────────────────────────────

export const prospectCreateSchema = z.object({
  companyName: z.string().trim().min(1, "Company name is required").max(200),
  contactName: nullableText(150),
  decisionMakerRole: nullableText(150),
  email: nullableEmail,
  website: nullableText(500),
  linkedinUrl: nullableText(500),
  country: nullableText(100),
  industry: nullableText(100),
  companySize: nullableText(60),
  opportunity: nullableText(3000),
  businessEvidence: nullableText(5000),
  researchSource: nullableText(300),
  priority: z.enum(["HIGH", "MEDIUM", "LOW"]).default("MEDIUM"),
  notes: nullableText(5000),
});

export const prospectUpdateSchema = prospectCreateSchema.partial();

// ── Import ──────────────────────────────────────────────────────────────────

export const importCommitSchema = z.object({
  filename: z.string().trim().min(1).max(255),
  fileType: z.string().trim().max(20).optional(),
  mapping: z.record(z.string(), z.string().nullable()),
  rows: z.array(z.record(z.string(), z.unknown())).min(1, "There are no rows to import").max(MAX_IMPORT_ROWS),
});

// ── AI research & drafts ────────────────────────────────────────────────────

export const researchBatchSchema = z.object({
  prospectIds: z
    .array(z.string().trim().min(1))
    .min(1, "Select at least one prospect")
    .max(MAX_BULK_RESEARCH, `You can research up to ${MAX_BULK_RESEARCH} prospects at a time`),
});

export const draftGenerateSchema = z.object({
  prospectIds: z
    .array(z.string().trim().min(1))
    .min(1, "Select at least one prospect")
    .max(MAX_BULK_DRAFT_GENERATION, `You can generate up to ${MAX_BULK_DRAFT_GENERATION} emails at a time`),
  style: z.enum(["PROFESSIONAL_DIRECT", "CONSULTATIVE", "SHORT_CONVERSATIONAL"]),
});

export const draftUpdateSchema = z
  .object({
    subject: z.string().trim().min(1, "Subject is required").max(200).optional(),
    body: z.string().trim().min(1, "Email body is required").max(10000).optional(),
  })
  .refine((data) => data.subject !== undefined || data.body !== undefined, {
    message: "Provide a subject or body to update.",
  });

export const draftRegenerateSchema = z.object({
  style: z.enum(["PROFESSIONAL_DIRECT", "CONSULTATIVE", "SHORT_CONVERSATIONAL"]).optional(),
});

export const draftRejectSchema = z.object({
  reason: nullableText(1000),
});

export const draftBulkIdsSchema = z.object({
  draftIds: z.array(z.string().trim().min(1)).min(1, "Select at least one email").max(100),
});

export const draftBulkRejectSchema = draftBulkIdsSchema.extend({
  reason: nullableText(500),
});

// ── Email accounts ──────────────────────────────────────────────────────────

export const resendAccountSchema = z.object({
  displayName: z.string().trim().min(1, "Display name is required").max(100),
  email: z.string().trim().toLowerCase().email("Enter the verified sender email").max(254),
  apiKey: z
    .string()
    .trim()
    .min(10, "Enter your Resend API key")
    .max(300)
    .startsWith("re_", "Resend API keys start with re_"),
  dailyLimit: z.coerce.number().int().min(1).max(5000).optional(),
  hourlyLimit: z.coerce.number().int().min(1).max(1000).optional(),
  minIntervalSeconds: z.coerce.number().int().min(0).max(3600).optional(),
  isDefault: z.boolean().optional(),
});

export const accountUpdateSchema = z
  .object({
    displayName: z.string().trim().min(1).max(100).optional(),
    apiKey: z
      .string()
      .trim()
      .min(10)
      .max(300)
      .startsWith("re_", "Resend API keys start with re_")
      .optional(),
    dailyLimit: z.coerce.number().int().min(1).max(5000).optional(),
    hourlyLimit: z.coerce.number().int().min(1).max(1000).optional(),
    minIntervalSeconds: z.coerce.number().int().min(0).max(3600).optional(),
    isDefault: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: "Nothing to update." });

// ── Campaigns ───────────────────────────────────────────────────────────────

export const campaignCreateSchema = z.object({
  name: z.string().trim().min(1, "Campaign name is required").max(120),
  description: nullableText(1000),
  emailAccountId: z.string().trim().min(1, "Choose a sender account"),
  prospectIds: z
    .array(z.string().trim().min(1))
    .min(1, "Select at least one prospect with an approved email")
    .max(500, "A campaign can include up to 500 prospects at a time"),
  dailyLimit: z.coerce.number().int().min(1).max(5000),
  hourlyLimit: z.coerce.number().int().min(1).max(1000),
  minIntervalSeconds: z.coerce.number().int().min(0).max(3600),
});

export const campaignStartSchema = z.object({
  startAt: z
    .preprocess(
      emptyToNull,
      z
        .string()
        .refine((value) => !Number.isNaN(new Date(value).getTime()), "Enter a valid start time")
        .nullable()
        .optional(),
    )
    .transform((value) => value ?? null),
});

export const markReplySchema = z.object({
  sentiment: z.enum(["POSITIVE", "NEUTRAL", "NEGATIVE", "UNKNOWN"]).default("UNKNOWN"),
  excerpt: nullableText(2000),
});

// ── Settings / suppression ──────────────────────────────────────────────────

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(1, "Your name is required").max(120),
  title: z.string().trim().min(1, "Your title is required").max(120),
});

export const organizationUpdateSchema = z.object({
  orgName: z.string().trim().min(1, "Organization name is required").max(160),
  senderCompanyName: z.string().trim().min(1, "Sender company name is required").max(120),
  complianceAddress: z
    .string()
    .trim()
    .min(10, "Add a registered postal address for outreach compliance")
    .max(500),
  supportEmail: z.string().trim().toLowerCase().email("Enter a valid support email").max(254),
  website: optionalUrl,
  defaultStyle: z.enum(["PROFESSIONAL_DIRECT", "CONSULTATIVE", "SHORT_CONVERSATIONAL"]),
  timezone: z.string().trim().min(1).max(64),
  calendarLink: optionalUrl,
});

export const settingsUpdateSchema = z.object({
  profile: profileUpdateSchema,
  organization: organizationUpdateSchema.optional(),
});

export const suppressionCreateSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(254),
  reason: z.enum(["MANUAL", "UNSUBSCRIBED", "HARD_BOUNCE", "COMPLAINT", "INVALID"]).default("MANUAL"),
  notes: nullableText(500),
});

// ── Pagination ──────────────────────────────────────────────────────────────

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
