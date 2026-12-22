import { z } from "zod";

// ── Research output ─────────────────────────────────────────────────────────

export const researchEvidenceSchema = z.object({
  claim: z.string().trim().min(1).max(800),
  sourceUrl: z.string().trim().max(1000).nullable().default(null),
  sourceTitle: z.string().trim().max(300).nullable().default(null),
});

export const technologyOpportunitySchema = z.object({
  area: z.string().trim().min(1).max(200),
  rationale: z.string().trim().min(1).max(800),
  evidence: z.string().trim().min(1).max(800),
});

export const researchResultSchema = z.object({
  companySummary: z.string().trim().max(1500),
  industry: z.string().trim().max(150).nullable(),
  businessModel: z.string().trim().max(1000).nullable(),
  offerings: z.array(z.string().trim().min(1).max(300)).max(12),
  documentedActivities: z.array(z.string().trim().min(1).max(500)).max(12),
  decisionMakerContext: z.string().trim().max(1000).nullable(),
  operationalSignals: z.array(z.string().trim().min(1).max(500)).max(10),
  technologyOpportunities: z.array(technologyOpportunitySchema).max(6),
  bracketsLabFit: z.string().trim().max(1200),
  evidence: z.array(researchEvidenceSchema).max(12),
  missingInformation: z.array(z.string().trim().min(1).max(300)).max(12),
  confidence: z.number().int().min(0).max(100),
  needsManualReview: z.boolean(),
  reasoning: z.string().trim().max(2000),
});

export type ResearchResult = z.infer<typeof researchResultSchema>;

export type ResearchEvidence = z.infer<typeof researchEvidenceSchema>;
export type TechnologyOpportunity = z.infer<typeof technologyOpportunitySchema>;

const nullableString = { type: ["string", "null"] } as const;

/** JSON Schema for OpenAI Structured Outputs (strict mode requires all keys). */
export const RESEARCH_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "companySummary",
    "industry",
    "businessModel",
    "offerings",
    "documentedActivities",
    "decisionMakerContext",
    "operationalSignals",
    "technologyOpportunities",
    "bracketsLabFit",
    "evidence",
    "missingInformation",
    "confidence",
    "needsManualReview",
    "reasoning",
  ],
  properties: {
    companySummary: { type: "string" },
    industry: nullableString,
    businessModel: nullableString,
    offerings: { type: "array", items: { type: "string" } },
    documentedActivities: { type: "array", items: { type: "string" } },
    decisionMakerContext: nullableString,
    operationalSignals: { type: "array", items: { type: "string" } },
    technologyOpportunities: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["area", "rationale", "evidence"],
        properties: {
          area: { type: "string" },
          rationale: { type: "string" },
          evidence: { type: "string" },
        },
      },
    },
    bracketsLabFit: { type: "string" },
    evidence: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["claim", "sourceUrl", "sourceTitle"],
        properties: {
          claim: { type: "string" },
          sourceUrl: nullableString,
          sourceTitle: nullableString,
        },
      },
    },
    missingInformation: { type: "array", items: { type: "string" } },
    confidence: { type: "integer" },
    needsManualReview: { type: "boolean" },
    reasoning: { type: "string" },
  },
} as const;

// ── Email draft output ──────────────────────────────────────────────────────

export const draftEvidenceSchema = z.object({
  claim: z.string().trim().min(1).max(800),
  sourceUrl: z.string().trim().max(1000).nullable().default(null),
});

export const draftResultSchema = z.object({
  subject: z.string().trim().min(1).max(300),
  body: z.string().trim().min(1).max(12000),
  reasoning: z.string().trim().min(1).max(4000),
  confidenceScore: z.number().int().min(0).max(100),
  evidenceUsed: z.array(draftEvidenceSchema).max(12),
  missingInformationWarnings: z.array(z.string().trim().min(1).max(400)).max(12),
});

export type DraftResult = z.infer<typeof draftResultSchema>;

export const DRAFT_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["subject", "body", "reasoning", "confidenceScore", "evidenceUsed", "missingInformationWarnings"],
  properties: {
    subject: { type: "string" },
    body: { type: "string" },
    reasoning: { type: "string" },
    confidenceScore: { type: "integer" },
    evidenceUsed: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["claim", "sourceUrl"],
        properties: {
          claim: { type: "string" },
          sourceUrl: nullableString,
        },
      },
    },
    missingInformationWarnings: { type: "array", items: { type: "string" } },
  },
} as const;

export interface ResearchSource {
  url: string;
  title: string;
  type: "website" | "search";
}
