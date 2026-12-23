// Client-safe constants and labels. Do not import Prisma or server-only modules here.

export const APP_NAME = "PartnerPulse";
export const APP_TAGLINE = "Research-led B2B outreach";

export type EmailStyleValue = "PROFESSIONAL_DIRECT" | "CONSULTATIVE" | "SHORT_CONVERSATIONAL";

export const EMAIL_STYLES: Array<{
  value: EmailStyleValue;
  label: string;
  shortLabel: string;
  description: string;
  bestFor: string;
}> = [
  {
    value: "PROFESSIONAL_DIRECT",
    label: "Professional & direct",
    shortLabel: "Professional",
    description:
      "Clear, concise and business-focused. States the observed capability, the potential opportunity and the ask without filler.",
    bestFor: "Founders, CTOs and busy operators",
  },
  {
    value: "CONSULTATIVE",
    label: "Consultative & relationship-focused",
    shortLabel: "Consultative",
    description:
      "A warmer, more exploratory tone that frames BracketzLab as a long-term external technology partner.",
    bestFor: "Established companies and senior leaders",
  },
  {
    value: "SHORT_CONVERSATIONAL",
    label: "Short & conversational",
    shortLabel: "Short",
    description:
      "A brief, human note with one specific observation and a low-friction question. Ideal for mobile readers.",
    bestFor: "First-touch outreach and follow-ups",
  },
];

export function emailStyleLabel(value: string) {
  return EMAIL_STYLES.find((style) => style.value === value)?.label ?? value;
}

export type ProspectPriority = "HIGH" | "MEDIUM" | "LOW";
export type PriorityValue = ProspectPriority;
export const PRIORITY_LABELS: Record<ProspectPriority, string> = {
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
};

export type ProspectStatusValue =
  | "NEW"
  | "RESEARCH_PENDING"
  | "RESEARCHED"
  | "NEEDS_REVIEW"
  | "READY"
  | "CONTACTED"
  | "REPLIED"
  | "UNSUBSCRIBED"
  | "BOUNCED"
  | "ARCHIVED";

export const PROSPECT_STATUS_LABELS: Record<ProspectStatusValue, string> = {
  NEW: "New",
  RESEARCH_PENDING: "Research pending",
  RESEARCHED: "Researched",
  NEEDS_REVIEW: "Needs review",
  READY: "Ready to contact",
  CONTACTED: "Contacted",
  REPLIED: "Replied",
  UNSUBSCRIBED: "Unsubscribed",
  BOUNCED: "Bounced",
  ARCHIVED: "Archived",
};

export type ResearchStatusValue = "PENDING" | "IN_PROGRESS" | "COMPLETED" | "NEEDS_REVIEW" | "FAILED";
export const RESEARCH_STATUS_LABELS: Record<ResearchStatusValue, string> = {
  PENDING: "Not researched",
  IN_PROGRESS: "Researching",
  COMPLETED: "Completed",
  NEEDS_REVIEW: "Needs manual review",
  FAILED: "Research failed",
};

export type DraftStatusValue = "DRAFT" | "APPROVED" | "REJECTED";
export const DRAFT_STATUS_LABELS: Record<DraftStatusValue, string> = {
  DRAFT: "Needs review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

export type CampaignStatusValue = "DRAFT" | "SCHEDULED" | "ACTIVE" | "PAUSED" | "COMPLETED" | "STOPPED";
export const CAMPAIGN_STATUS_LABELS: Record<CampaignStatusValue, string> = {
  DRAFT: "Draft",
  SCHEDULED: "Scheduled",
  ACTIVE: "Active",
  PAUSED: "Paused",
  COMPLETED: "Completed",
  STOPPED: "Stopped",
};

export type RecipientStatusValue =
  | "PENDING"
  | "SENDING"
  | "SENT"
  | "DELIVERED"
  | "BOUNCED"
  | "FAILED"
  | "REPLIED"
  | "UNSUBSCRIBED"
  | "SKIPPED"
  | "CANCELLED";

export const RECIPIENT_STATUS_LABELS: Record<RecipientStatusValue, string> = {
  PENDING: "Queued",
  SENDING: "Sending",
  SENT: "Sent",
  DELIVERED: "Delivered",
  BOUNCED: "Bounced",
  FAILED: "Failed",
  REPLIED: "Replied",
  UNSUBSCRIBED: "Unsubscribed",
  SKIPPED: "Skipped",
  CANCELLED: "Cancelled",
};

export type ReplySentimentValue = "UNKNOWN" | "POSITIVE" | "NEUTRAL" | "NEGATIVE";
export const REPLY_SENTIMENT_LABELS: Record<ReplySentimentValue, string> = {
  UNKNOWN: "Unclassified",
  POSITIVE: "Positive",
  NEUTRAL: "Neutral",
  NEGATIVE: "Negative",
};

export type ProviderValue = "GMAIL" | "RESEND" | "SMTP";
export const PROVIDER_LABELS: Record<ProviderValue, string> = {
  GMAIL: "Gmail",
  RESEND: "Resend",
  SMTP: "SMTP",
};

export type AccountStatusValue = "CONNECTED" | "NEEDS_REATTENTION" | "DISCONNECTED";
export const ACCOUNT_STATUS_LABELS: Record<AccountStatusValue, string> = {
  CONNECTED: "Connected",
  NEEDS_REATTENTION: "Needs reconnection",
  DISCONNECTED: "Disconnected",
};

export type SuppressionReasonValue = "UNSUBSCRIBED" | "HARD_BOUNCE" | "COMPLAINT" | "MANUAL" | "INVALID";
export const SUPPRESSION_REASON_LABELS: Record<SuppressionReasonValue, string> = {
  UNSUBSCRIBED: "Unsubscribed",
  HARD_BOUNCE: "Hard bounce",
  COMPLAINT: "Complaint",
  MANUAL: "Manually suppressed",
  INVALID: "Invalid address",
};

export type RecipientStatus = RecipientStatusValue;

// ── Import field definitions ────────────────────────────────────────────────

export type ImportFieldKey =
  | "companyName"
  | "decisionMakerRole"
  | "contactName"
  | "email"
  | "website"
  | "linkedinUrl"
  | "country"
  | "industry"
  | "companySize"
  | "opportunity"
  | "businessEvidence"
  | "researchSource"
  | "priority"
  | "notes";

export interface ImportFieldDefinition {
  key: ImportFieldKey;
  label: string;
  required?: boolean;
  description: string;
  aliases: string[];
}

export const IMPORT_FIELDS: ImportFieldDefinition[] = [
  {
    key: "companyName",
    label: "Company Name",
    required: true,
    description: "Legal or trading name of the prospect company.",
    aliases: ["company", "company name", "organisation", "organization", "business", "business name", "account", "account name", "prospect", "prospect company"],
  },
  {
    key: "decisionMakerRole",
    label: "Decision Maker / Role",
    description: "Target role, e.g. Founder, Operations Manager. Marked unverified when supplied as a target.",
    aliases: ["decision maker", "decision-maker", "role", "job title", "title", "position", "designation", "target role"],
  },
  {
    key: "contactName",
    label: "Contact Name",
    description: "A real, verified person's name. Leave blank when unknown — never guess.",
    aliases: ["contact", "contact name", "full name", "name", "person", "first name"],
  },
  {
    key: "email",
    label: "Email",
    description: "Contact or general business email address.",
    aliases: ["email", "e-mail", "email address", "mail", "work email", "contact email"],
  },
  {
    key: "website",
    label: "Website",
    description: "Company website URL used as the primary research source.",
    aliases: ["website", "web site", "url", "domain", "company website", "company url", "web"],
  },
  {
    key: "linkedinUrl",
    label: "LinkedIn",
    description: "Company or contact LinkedIn URL.",
    aliases: ["linkedin", "linkedin url", "linkedin profile", "company linkedin"],
  },
  {
    key: "country",
    label: "Country",
    description: "Headquarters or operating country.",
    aliases: ["country", "region", "location", "market", "nation"],
  },
  {
    key: "industry",
    label: "Industry",
    description: "Industry or vertical, e.g. Logistics, Manufacturing.",
    aliases: ["industry", "sector", "vertical", "category", "business type"],
  },
  {
    key: "companySize",
    label: "Company Size",
    description: "Employee count or band, e.g. 11–50.",
    aliases: ["company size", "size", "employees", "headcount", "employee count", "staff size"],
  },
  {
    key: "opportunity",
    label: "Opportunity",
    description: "Hypothesised technology opportunity from your own prospecting notes (a hint, not a fact).",
    aliases: ["opportunity", "opportunities", "potential opportunity", "tech opportunity", "use case", "pain point"],
  },
  {
    key: "businessEvidence",
    label: "Business Evidence",
    description: "Publicly documented facts about what the company does.",
    aliases: ["business evidence", "evidence", "research notes", "notes on business", "what they do", "description", "summary", "business description"],
  },
  {
    key: "researchSource",
    label: "Research Source",
    description: "Where the evidence came from, e.g. Company website.",
    aliases: ["research source", "source", "sources", "data source", "reference"],
  },
  {
    key: "priority",
    label: "Priority",
    description: "High, Medium or Low.",
    aliases: ["priority", "tier", "importance", "rating"],
  },
  {
    key: "notes",
    label: "Notes",
    description: "Internal notes. Never included in the email.",
    aliases: ["notes", "note", "internal notes", "comments", "remarks"],
  },
];

export const IMPORT_FIELD_KEYS = IMPORT_FIELDS.map((field) => field.key);

export const SAMPLE_IMPORT_ROWS: Array<Record<string, string>> = [
  {
    "Company Name": "JATT Logistics",
    "Decision Maker": "Founder / Managing Director",
    "Contact Name": "Unknown",
    Email: "operations@jattlogistics.com",
    Website: "https://jattlogistics.com",
    LinkedIn: "https://www.linkedin.com/company/jatt-logistics",
    Country: "Australia",
    Industry: "Logistics",
    "Company Size": "11–50",
    Opportunity: "Warehouse management dashboards, shipment tracking, inventory visibility",
    "Business Evidence": "Provides real-time inventory and tracking services for warehouse and delivery operations.",
    "Research Source": "Company website",
    Priority: "High",
  },
  {
    "Company Name": "Northwind Precision Manufacturing",
    "Decision Maker": "Operations Director",
    "Contact Name": "",
    Email: "info@northwindprecision.example",
    Website: "https://northwindprecision.example",
    LinkedIn: "",
    Country: "United Kingdom",
    Industry: "Manufacturing",
    "Company Size": "51–200",
    Opportunity: "Production scheduling visibility and maintenance workflow automation",
    "Business Evidence": "Precision components manufacturer serving automotive and aerospace customers.",
    "Research Source": "Company website",
    Priority: "Medium",
  },
];

// ── Limits / guardrails ─────────────────────────────────────────────────────

export const ACCOUNT_LIMIT_GUARDRAILS: Record<
  ProviderValue,
  { maxDaily: number; maxHourly: number; minIntervalSeconds: number; defaultDaily: number; defaultHourly: number; defaultIntervalSeconds: number }
> = {
  GMAIL: { maxDaily: 400, maxHourly: 80, minIntervalSeconds: 5, defaultDaily: 80, defaultHourly: 20, defaultIntervalSeconds: 45 },
  RESEND: { maxDaily: 500, maxHourly: 100, minIntervalSeconds: 2, defaultDaily: 200, defaultHourly: 50, defaultIntervalSeconds: 5 },
  SMTP: { maxDaily: 500, maxHourly: 100, minIntervalSeconds: 5, defaultDaily: 200, defaultHourly: 50, defaultIntervalSeconds: 15 },
};

export const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 2000;
export const MAX_BULK_RESEARCH = 25;
export const MAX_BULK_DRAFT_GENERATION = 25;

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const UNKNOWN_PLACEHOLDERS = new Set([
  "unknown",
  "n/a",
  "na",
  "none",
  "null",
  "-",
  "--",
  "not available",
  "not known",
  "tbd",
  "to be determined",
  "?",
]);

export function isPlaceholder(value: string | null | undefined) {
  if (!value) return true;
  return UNKNOWN_PLACEHOLDERS.has(value.trim().toLowerCase());
}
