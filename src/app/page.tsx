import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  AtSign,
  BadgeCheck,
  BarChart3,
  Check,
  EyeOff,
  FileSpreadsheet,
  Globe,
  Layers,
  LayoutDashboard,
  LockKeyhole,
  PenLine,
  Search,
  Send,
  Server,
  Settings,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCurrentSession } from "@/lib/auth";
import { LandingMotion } from "./landing-motion";

export const metadata: Metadata = {
  title: { absolute: "PartnerPulse — Research-led B2B outreach" },
  description:
    "PartnerPulse by BracketzLab turns a spreadsheet of prospects into evidence-backed, human-reviewed email campaigns — with compliance built into every send.",
};

export const dynamic = "force-dynamic";

function revealDelay(ms: number): CSSProperties {
  return { "--reveal-delay": `${ms}ms` } as CSSProperties;
}

interface WorkflowStep {
  step: string;
  title: string;
  description: string;
  icon: LucideIcon;
}

const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    step: "01",
    title: "Import your list",
    description:
      "Drop in an Excel or CSV file. Columns auto-map, duplicates and missing details are flagged, and you edit every row before committing.",
    icon: FileSpreadsheet,
  },
  {
    step: "02",
    title: "Research with evidence",
    description:
      "PartnerPulse fetches the prospect's website and records claims with source URLs and confidence. Thin evidence is sent to manual review.",
    icon: Sparkles,
  },
  {
    step: "03",
    title: "Generate grounded drafts",
    description:
      "Pick one of three tones and generate versioned emails that show the evidence used, reasoning, confidence and missing-info warnings.",
    icon: PenLine,
  },
  {
    step: "04",
    title: "Review & approve",
    description:
      "A person edits, regenerates, approves or rejects every draft. Approved drafts are snapshotted for sending and edits reset approval.",
    icon: BadgeCheck,
  },
  {
    step: "05",
    title: "Launch a paced campaign",
    description:
      "Select only eligible prospects, choose a connected sender, set conservative limits and start now or schedule for later.",
    icon: Send,
  },
  {
    step: "06",
    title: "Send, sync & measure",
    description:
      "The worker sends with retries and idempotency, syncs replies and bounces, and records every outcome from stored data — never estimates.",
    icon: BarChart3,
  },
];

const REVIEW_POINTS = [
  {
    title: "Evidence used",
    description: "Every accepted claim keeps its source URL and confidence score, so you can verify it in one click.",
    icon: Globe,
  },
  {
    title: "Missing-info warnings",
    description: "Gaps are surfaced as warnings — never padded with guessed names, facts or metrics.",
    icon: Search,
  },
  {
    title: "Editable, versioned drafts",
    description: "Edit or regenerate with full version history. Any edit resets approval and cancels queued sends.",
    icon: PenLine,
  },
];

const ANALYTICS_POINTS = [
  {
    title: "Measured from stored records",
    description:
      "Imported, researched, drafted, approved, sent, delivered, bounced, replied and unsubscribed — read directly from your database.",
    icon: BarChart3,
  },
  {
    title: "Reply intelligence",
    description: "Positive, neutral and negative reply sentiment plus campaign reply rates, tracked separately and honestly.",
    icon: BadgeCheck,
  },
  {
    title: "Zero open tracking",
    description: "No tracking pixels are inserted, so there are no inflated open-rate claims. Only real outcomes are reported.",
    icon: EyeOff,
  },
];

interface FeatureGroup {
  title: string;
  tagline: string;
  icon: LucideIcon;
  items: string[];
}

const FEATURE_GROUPS: FeatureGroup[] = [
  {
    title: "Prospect directory",
    tagline: "One searchable home for every company and contact in your pipeline.",
    icon: Users,
    items: [
      "Search, filter and sort by status, priority, industry and more",
      "Detailed prospect profiles with inline editing and manual add",
      "Soft archive and restore without losing history",
      "Workflow statuses from New and Researched to Replied, Bounced and Unsubscribed",
      "CSV export plus bulk selection to queue research or email generation",
    ],
  },
  {
    title: "Excel & CSV import",
    tagline: "Bring a messy spreadsheet and leave with clean, validated prospects.",
    icon: FileSpreadsheet,
    items: [
      "Supports .xlsx, .xls and .csv files with size and row limits",
      "Automatic column mapping with manual remapping for any column",
      "Row-level validation with clear errors versus warnings",
      "Duplicate detection against your workspace and within the file",
      "Editable preview with per-row include or exclude controls",
      "Unknown columns preserved as custom fields, plus a downloadable CSV template",
    ],
  },
  {
    title: "Evidence-based AI research",
    tagline: "Facts first. If the evidence isn't there, PartnerPulse asks for a human.",
    icon: Sparkles,
    items: [
      "Fetches the prospect's public website and extracts grounded facts",
      "Every claim stores a source URL and confidence score",
      "Thin or missing evidence is flagged Needs manual review — never guessed",
      "OpenAI structured outputs or a deterministic, extractive mock provider",
      "Optional web search with verified citations only",
      "Single or batch research through the background job queue",
    ],
  },
  {
    title: "Email generator & review workspace",
    tagline: "Grounded drafts in three tones, behind a human approval gate.",
    icon: PenLine,
    items: [
      "Three tones: professional & direct, consultative, short & conversational",
      "Versioned drafts with regenerate and full version history",
      "Review evidence used, reasoning, confidence score and missing-info warnings",
      "Edit, save, regenerate, approve or reject — plus bulk approve and bulk reject",
      "Editing an approved draft resets approval and cancels queued sends",
      "Drafts are never auto-approved and never auto-sent",
    ],
  },
  {
    title: "Campaign builder & lifecycle",
    tagline: "Turn approved emails into carefully paced, snapshot-backed campaigns.",
    icon: Send,
    items: [
      "Only eligible prospects with a current approved draft can be selected",
      "Subject and body are snapshotted per recipient with idempotency keys",
      "Start now or schedule for later",
      "Pause, resume or stop at any time",
      "Per-recipient status, sent snapshots, and reply logging with sentiment and excerpt",
      "Guarded retries for safe failures without duplicate emails",
    ],
  },
  {
    title: "Sending safeguards",
    tagline: "Conservative limits and hard stops, enforced before every send.",
    icon: ShieldCheck,
    items: [
      "Rolling 24-hour and 1-hour limits plus a minimum interval between sends",
      "Campaign limits capped by account and provider ceilings — never above",
      "Idempotency keys and retry backoff for transient provider failures",
      "Re-checks suppression and unsubscribe status before every single send",
      "Automatic pause on account or authentication errors",
      "Hard bounces, complaints and unsubscribes suppress the address automatically",
      "Single-worker lock prevents concurrent campaign sending",
    ],
  },
  {
    title: "Sending identities",
    tagline: "Connect Gmail, Resend or SMTP — credentials stay encrypted end to end.",
    icon: AtSign,
    items: [
      "Gmail OAuth 2.0 with send and readonly scopes plus token refresh",
      "Resend API-key senders with signed, deduplicated webhooks",
      "Server-managed SMTP mailbox support",
      "AES-256-GCM encrypted credentials, never returned to the browser",
      "Default sender selection and per-account sending limits",
      "Gmail reply, bounce and delivery-notice sync",
      "Clear Needs reconnection state and admin-only account management",
    ],
  },
  {
    title: "Analytics you can trust",
    tagline: "Measured from stored records — never estimated or inflated.",
    icon: BarChart3,
    items: [
      "Full funnel: imported, researched, drafted, approved, rejected, sent, delivered",
      "Outcomes: bounced, failed, replied, positive replies, unsubscribed and suppressed",
      "Reply sentiment tracking across positive, neutral and negative",
      "Campaign performance with reply rate and per-campaign breakdown",
      "14-day sent versus replied trend with 7 / 30 / 90 / 365-day and all-time ranges",
      "Opens are explicitly not tracked — no pixels and no open-rate claims",
    ],
  },
  {
    title: "Compliance & unsubscribe",
    tagline: "Every outbound email carries the right footer and a real, lasting opt-out.",
    icon: BadgeCheck,
    items: [
      "Sender company name, registered postal address and support email in every footer",
      "List-Unsubscribe and RFC 8058 one-click unsubscribe headers",
      "Public confirmation page where GET never triggers an unsubscribe",
      "Permanent unsubscribe records that cannot be removed or re-enabled",
      "Searchable suppression list with reasons, notes and manual entries",
      "Campaigns are blocked until a real compliance postal address is configured",
    ],
  },
  {
    title: "Workspace settings",
    tagline: "Your organization's identity, defaults and integration health in one place.",
    icon: Settings,
    items: [
      "Profile, organization name, website and calendar link",
      "Sender identity, support email and compliance postal address",
      "Default email tone, timezone and optional AI model override",
      "Suppression and permanent unsubscribe management",
      "Background queue counts: pending, processing, failed and completed",
      "Integration readiness for AI, Gmail, Resend, SMTP and cron",
    ],
  },
  {
    title: "Security & roles",
    tagline: "Serious controls for an internal, invite-only outreach workspace.",
    icon: LockKeyhole,
    items: [
      "Database-backed sessions in HttpOnly, SameSite cookies",
      "bcrypt password hashing and generic login errors with timing equalisation",
      "Role-based access for Super Admin, Admin and Member",
      "Same-origin enforcement on every mutating API request",
      "Zod validation on write endpoints and hardened response headers",
      "Database-backed login rate limiting",
      "Audit trail in ActivityLog for sign-ins, imports, approvals, campaigns, settings and more",
    ],
  },
  {
    title: "Background worker & cron",
    tagline: "Reliable background execution for research, drafts, sending and sync.",
    icon: Server,
    items: [
      "Long-running worker or one-shot tick for cron and debugging",
      "Protected HTTP cron endpoint using CRON_SECRET or an admin session",
      "Background jobs for AI research, draft generation and campaign sends",
      "Scheduled campaigns activate automatically when they are due",
      "Retry backoff, idempotent jobs and single-worker locking",
      "Docker Compose setup with separate web and worker services",
    ],
  },
];

const GUARDRAILS: Array<{ title: string; description: string; icon: LucideIcon }> = [
  {
    title: "Nothing auto-sends",
    description: "Every draft is created as a draft and needs explicit human approval before it can enter a campaign.",
    icon: BadgeCheck,
  },
  {
    title: "No evidence, no draft",
    description:
      "Drafts can only be generated from completed research with verifiable sources. Weak evidence goes to manual review.",
    icon: Search,
  },
  {
    title: "Opens are never tracked",
    description: "No tracking pixels are inserted and no open-rate claims are made. Only real, stored outcomes are reported.",
    icon: EyeOff,
  },
  {
    title: "One-click, permanent opt-out",
    description:
      "RFC 8058 headers, a public confirmation page and permanent unsubscribe records keep every send respectful.",
    icon: ShieldCheck,
  },
  {
    title: "Conservative by default",
    description:
      "Rolling send caps, minimum intervals, idempotency keys, retry backoff and automatic pause on account problems.",
    icon: Layers,
  },
  {
    title: "Encrypted & auditable",
    description:
      "Provider credentials use AES-256-GCM encryption, roles guard sensitive actions, and activity is written to an audit log.",
    icon: LockKeyhole,
  },
];

const HERO_POINTS = ["Evidence behind every email", "Human-approved before sending", "Built-in compliance footers"];

const INTEGRATIONS = [
  "Gmail OAuth",
  "Resend",
  "SMTP",
  "OpenAI",
  "PostgreSQL",
  "Prisma",
  "Docker",
  "Svix webhooks",
  "Zod",
];

function BrandMark({ compact = false, variant = "light" }: { compact?: boolean; variant?: "light" | "dark" }) {
  return (
    <Link href="/" className="group flex items-center gap-3" aria-label="PartnerPulse home">
      <span className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-600 shadow-[0_10px_28px_-10px_rgba(16,185,129,0.75)] ring-1 ring-emerald-300/40 transition-transform duration-300 group-hover:scale-105 group-hover:rotate-[-3deg]">
        <span className="absolute inset-[1px] rounded-[14px] bg-gradient-to-b from-white/30 to-transparent" />
        <Activity className="relative h-5 w-5 text-white drop-shadow-[0_1px_2px_rgba(6,78,59,0.35)]" strokeWidth={2.6} />
      </span>
      <span className="leading-tight">
        <span
          className={
            variant === "light"
              ? "block text-[17px] font-semibold tracking-[-0.01em] text-navy-950"
              : "block text-[17px] font-semibold tracking-[-0.01em] text-white"
          }
        >
          PartnerPulse
        </span>
        {!compact ? (
          <span
            className={
              variant === "light"
                ? "block text-[10px] font-semibold uppercase tracking-[0.22em] text-sage-500"
                : "block text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-200/75"
            }
          >
            by BracketzLab
          </span>
        ) : null}
      </span>
    </Link>
  );
}

function HeroNetwork() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 820"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-50"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id="pp-hero-line" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#10b981" stopOpacity="0" />
          <stop offset="50%" stopColor="#10b981" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#11b89c" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="pp-hero-node" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#34d399" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#34d399" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g fill="none" stroke="url(#pp-hero-line)" strokeWidth="1.4">
        <path d="M-40 220 C 260 120, 420 340, 760 240 S 1220 100, 1500 220" />
        <path
          d="M-40 470 C 240 560, 520 360, 820 460 S 1240 620, 1500 430"
          strokeDasharray="6 10"
          className="animate-dash"
        />
        <path d="M120 860 C 300 560, 640 640, 860 420 S 1180 220, 1480 80" />
      </g>
      <g fill="url(#pp-hero-node)" className="animate-pulse-soft">
        <circle cx="245" cy="196" r="26" />
        <circle cx="760" cy="240" r="32" />
        <circle cx="1160" cy="150" r="22" />
        <circle cx="520" cy="436" r="20" />
        <circle cx="1010" cy="530" r="26" />
      </g>
      <g fill="#059669">
        <circle cx="245" cy="196" r="3" />
        <circle cx="760" cy="240" r="4" />
        <circle cx="1160" cy="150" r="3" />
        <circle cx="520" cy="436" r="2.5" />
        <circle cx="1010" cy="530" r="3" />
      </g>
    </svg>
  );
}

function HeroProductPreview() {
  return (
    <div className="relative mx-auto w-full max-w-[520px] animate-fade-up" style={{ animationDelay: "220ms" }}>
      <div className="pointer-events-none absolute -inset-8 rounded-[40px] bg-emerald-400/10 blur-3xl" />

      <div className="animate-float-slow">
        <div
          data-tilt
          className="tilt-card relative rounded-3xl border border-sage-200/80 bg-white/85 p-2.5 shadow-elevated backdrop-blur-xl"
        >
          <div className="overflow-hidden rounded-2xl border border-sage-200/70 bg-white">
            {/* Window chrome */}
            <div className="flex items-center justify-between border-b border-sage-100 bg-sage-50/70 px-4 py-3">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-300" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
              </div>
              <p className="text-[11px] font-medium text-sage-500">Email Generator · Draft v2</p>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                <span className="animate-pulse-soft h-1.5 w-1.5 rounded-full bg-amber-500" /> Needs review
              </span>
            </div>

            <div className="space-y-4 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[13px] font-semibold text-navy-950">Atlas Logistics</p>
                  <p className="text-[11px] text-sage-500">Logistics · Prospect · Priority high</p>
                </div>
                <span className="rounded-full border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                  Consultative
                </span>
              </div>

              <div className="rounded-xl border border-sage-200/80 bg-sage-50/70 p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-sage-400">Subject</p>
                <p className="mt-1 text-[13px] font-medium text-navy-950">A question about your three distribution hubs</p>
                <div className="my-3 h-px bg-sage-200/70" />
                <p className="text-[12px] leading-relaxed text-sage-600">Hello Atlas Logistics Team,</p>
                <p className="mt-1.5 text-[12px] leading-relaxed text-sage-600">
                  While reviewing your website, we noticed you operate three distribution hubs across Victoria. We
                  partner with logistics teams to streamline warehouse coordination — would a short conversation be
                  useful?
                </p>
              </div>

              <div className="space-y-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-sage-400">Evidence used</p>
                <div className="flex items-center gap-2 rounded-lg border border-sage-200/80 bg-white px-3 py-2 shadow-[0_1px_2px_rgba(10,22,38,0.03)]">
                  <Globe className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span className="truncate text-[11px] text-sage-600">atlaslogistics.example/about</span>
                  <span className="ml-auto shrink-0 text-[10px] font-semibold text-emerald-700">92%</span>
                </div>
                <div className="flex items-center gap-2 rounded-lg border border-sage-200/80 bg-white px-3 py-2 shadow-[0_1px_2px_rgba(10,22,38,0.03)]">
                  <Globe className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span className="truncate text-[11px] text-sage-600">atlaslogistics.example/locations</span>
                  <span className="ml-auto shrink-0 text-[10px] font-semibold text-emerald-700">84%</span>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="text-sage-500">Overall confidence</span>
                  <span className="font-semibold text-emerald-700">86%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-sage-100">
                  <div className="animate-bar-grow relative h-full w-[86%] overflow-hidden rounded-full bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-400">
                    <span className="animate-shine absolute inset-y-0 left-0 w-1/3 bg-white/50 blur-[2px]" />
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-lg border border-amber-200/80 bg-amber-50/80 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                Missing verified contact name — the greeting uses the company team instead.
              </div>

              <div className="flex items-center gap-2 pt-1">
                <span className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-600 px-3 text-[12px] font-semibold text-white shadow-[0_1px_2px_rgba(5,46,38,0.25),0_10px_22px_-10px_rgba(16,185,129,0.6),inset_0_1px_0_rgba(255,255,255,0.22)]">
                  <Check className="h-3.5 w-3.5" /> Approve draft
                </span>
                <span className="inline-flex h-9 items-center justify-center rounded-xl border border-sage-200 bg-white px-3 text-[12px] font-medium text-sage-700 shadow-sm">
                  Regenerate
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Floating snapshot cards */}
      <div className="animate-float-card absolute -bottom-10 -left-3 hidden items-center gap-2.5 rounded-2xl border border-sage-200/80 bg-white/95 px-3.5 py-2.5 shadow-elevated backdrop-blur sm:flex lg:-left-6">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/70">
          <Sparkles className="h-4 w-4" />
        </span>
        <div className="leading-tight">
          <p className="text-[11px] font-semibold text-navy-950">Research complete</p>
          <p className="text-[10px] text-sage-500">4 cited claims · 86% confidence</p>
        </div>
      </div>

      <div className="animate-float-card-delayed absolute -right-3 -top-12 hidden items-center gap-2.5 rounded-2xl border border-sage-200/80 bg-white/95 px-3.5 py-2.5 shadow-elevated backdrop-blur sm:flex lg:-right-6">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-200/70">
          <ShieldCheck className="h-4 w-4" />
        </span>
        <div className="leading-tight">
          <p className="text-[11px] font-semibold text-navy-950">Campaign pacing</p>
          <p className="text-[10px] text-sage-500">40/day · 10/hour · 45s interval</p>
        </div>
      </div>
    </div>
  );
}

export default async function HomePage() {
  let session: Awaited<ReturnType<typeof getCurrentSession>> = null;
  try {
    session = await getCurrentSession();
  } catch {
    session = null;
  }

  const primaryHref = session ? "/dashboard" : "/login";
  const primaryLabel = session ? "Open workspace" : "Login";
  const year = new Date().getFullYear();

  return (
    <div className="min-h-screen overflow-x-clip bg-white">
      <LandingMotion />

      {/* ── Navigation ─────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 border-b border-sage-200/70 bg-sage-50/85 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
          <BrandMark />
          <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
            {[
              { href: "#workflow", label: "Workflow" },
              { href: "#features", label: "Features" },
              { href: "#analytics", label: "Analytics" },
              { href: "#guardrails", label: "Guardrails" },
            ].map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="relative rounded-lg px-3.5 py-2 text-[13px] font-medium text-sage-600 transition-colors after:absolute after:inset-x-3.5 after:bottom-1 after:h-px after:origin-left after:scale-x-0 after:bg-emerald-500 after:transition-transform after:duration-300 hover:text-emerald-800 hover:after:scale-x-100"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Button
              asChild
              size="sm"
              className="group h-10 px-4 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-glow"
            >
              <Link href={primaryHref}>
                {session ? (
                  <LayoutDashboard aria-hidden className="transition-transform duration-300 group-hover:scale-110" />
                ) : null}
                {primaryLabel}
                {session ? null : (
                  <ArrowRight aria-hidden className="transition-transform duration-300 group-hover:translate-x-0.5" />
                )}
              </Link>
            </Button>
          </div>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden">
          <div
            data-scroll-progress
            className="h-full w-full origin-left scale-x-0 bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400"
          />
        </div>
      </header>

      <main>
        {/* ── Hero ─────────────────────────────────────────────────────── */}
        <section className="relative overflow-hidden border-b border-sage-200/60 bg-gradient-to-b from-sage-50 via-sage-50/70 to-white text-navy-950">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="absolute inset-0 grid-pattern opacity-40" />
            <HeroNetwork />
            <div className="animate-aurora absolute -left-32 top-[-12%] h-[460px] w-[460px] rounded-full bg-emerald-400/20 blur-[120px]" />
            <div className="absolute -right-24 bottom-[-20%] h-[520px] w-[520px] rounded-full bg-teal-300/20 blur-[130px]" />
            <div className="absolute left-1/2 top-1/2 h-[360px] w-[360px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-300/10 blur-[110px]" />
            <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-white to-transparent" />
          </div>

          <div className="relative z-10 mx-auto max-w-7xl px-5 pb-16 pt-16 sm:px-8 sm:pt-20 lg:pb-24 lg:pt-24">
            <div className="grid items-center gap-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
              <div>
                <p
                  className="animate-fade-up inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/90 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]"
                  style={{ animationDelay: "40ms" }}
                >
                  <Sparkles className="h-3 w-3" /> Research-led B2B outreach · by BracketzLab
                </p>
                <h1
                  className="animate-fade-up mt-6 max-w-2xl text-balance text-[40px] font-semibold leading-[1.06] tracking-[-0.035em] text-navy-950 sm:text-[52px] lg:text-[58px]"
                  style={{ animationDelay: "100ms" }}
                >
                  Outreach that starts with{" "}
                  <span className="animate-gradient-pan bg-gradient-to-r from-emerald-700 via-emerald-500 to-teal-500 bg-clip-text text-transparent">
                    research, not guesswork.
                  </span>
                </h1>
                <p
                  className="animate-fade-up mt-6 max-w-xl text-[15.5px] leading-relaxed text-sage-600 sm:text-base"
                  style={{ animationDelay: "180ms" }}
                >
                  PartnerPulse turns a spreadsheet of prospects into evidence-backed, human-reviewed email campaigns.
                  Every email is grounded in cited research, approved by a person, and sent from your connected Gmail,
                  Resend or SMTP account under conservative, compliance-first safeguards.
                </p>

                <div
                  className="animate-fade-up mt-8 flex flex-col gap-3 sm:flex-row sm:items-center"
                  style={{ animationDelay: "260ms" }}
                >
                  <Button
                    asChild
                    size="lg"
                    className="group h-12 px-6 text-[15px] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-glow"
                  >
                    <Link href={primaryHref}>
                      {primaryLabel}
                      <ArrowRight aria-hidden className="transition-transform duration-300 group-hover:translate-x-1" />
                    </Link>
                  </Button>
                  <a
                    href="#features"
                    className="group inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-sage-200 bg-white px-6 text-[14px] font-semibold text-sage-700 shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-50/50 hover:text-emerald-900"
                  >
                    Explore all features
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 transition-transform duration-300 group-hover:translate-y-0.5">
                      <ArrowRight className="h-3 w-3 rotate-90" />
                    </span>
                  </a>
                </div>

                <ul className="animate-fade-up mt-8 flex flex-wrap gap-x-5 gap-y-2.5" style={{ animationDelay: "340ms" }}>
                  {HERO_POINTS.map((point) => (
                    <li key={point} className="inline-flex items-center gap-2 text-[12.5px] font-medium text-sage-600">
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/80">
                        <Check className="h-2.5 w-2.5" strokeWidth={3} />
                      </span>
                      {point}
                    </li>
                  ))}
                </ul>
              </div>

              <HeroProductPreview />
            </div>

            {/* Trust stats */}
            <dl
              className="animate-fade-up mt-16 grid grid-cols-2 gap-6 border-t border-sage-200/80 pt-8 sm:mt-20 md:grid-cols-4"
              style={{ animationDelay: "420ms" }}
            >
              {[
                { value: "0", label: "Auto-sent emails — every draft needs approval" },
                { value: "0", label: "Tracking pixels — opens are never tracked" },
                { value: "3", label: "Sending providers: Gmail, Resend and SMTP" },
                { value: "3", label: "Email tones, each grounded in evidence" },
              ].map((stat) => (
                <div key={stat.label} className="group transition-transform duration-300 hover:-translate-y-1">
                  <dt className="sr-only">{stat.label}</dt>
                  <dd>
                    <span className="block text-[30px] font-semibold leading-none tracking-[-0.03em] text-emerald-600 transition-colors duration-300 group-hover:text-emerald-700">
                      {stat.value}
                    </span>
                    <span className="mt-2 block text-[12px] leading-relaxed text-sage-500">{stat.label}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* ── Workflow ─────────────────────────────────────────────────── */}
        <section id="workflow" className="scroll-mt-24 bg-white py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div data-reveal className="mx-auto max-w-2xl text-center">
              <p className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/70 bg-emerald-50/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-800">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden /> How it works
              </p>
              <h2 className="mt-4 text-balance text-[30px] font-semibold leading-tight tracking-[-0.03em] text-navy-950 sm:text-[38px]">
                From spreadsheet to sent — with evidence at every step.
              </h2>
              <p className="mt-4 text-[15px] leading-relaxed text-sage-600">
                One connected workflow replaces scattered spreadsheets, copy-pasted research and unchecked blasts.
                Every stage leaves a reviewable record behind.
              </p>
            </div>

            <ol className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {WORKFLOW_STEPS.map((item, index) => {
                const Icon = item.icon;
                return (
                  <li
                    key={item.step}
                    data-reveal
                    style={revealDelay((index % 3) * 80)}
                    className="group relative overflow-hidden rounded-2xl border border-sage-200/80 bg-white p-6 shadow-card transition-all duration-300 hover:-translate-y-1 hover:border-emerald-300/70 hover:shadow-elevated"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-0.5 origin-left scale-x-0 bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-300 transition-transform duration-500 group-hover:scale-x-100"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute right-5 top-4 text-[34px] font-semibold leading-none tracking-[-0.04em] text-sage-100 transition-colors duration-300 group-hover:text-emerald-100"
                    >
                      {item.step}
                    </span>
                    <span className="icon-tile transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-110">
                      <Icon className="h-4 w-4" />
                    </span>
                    <h3 className="mt-4 text-[16px] font-semibold tracking-[-0.01em] text-navy-950">{item.title}</h3>
                    <p className="mt-2 text-[13.5px] leading-relaxed text-sage-600">{item.description}</p>
                  </li>
                );
              })}
            </ol>

            {/* Human-in-the-loop showcase */}
            <div className="mt-16 grid items-center gap-12 lg:mt-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
              <div data-reveal className="relative mx-auto w-full max-w-xl lg:mx-0">
                <div className="group relative overflow-hidden rounded-[28px] border border-sage-200/80 bg-sage-100 shadow-elevated">
                  <img
                    src="/images/review-workspace.jpg"
                    alt="A professional reviewing and typing a grounded email draft on a laptop"
                    width={1400}
                    height={932}
                    loading="lazy"
                    decoding="async"
                    className="aspect-[4/3] h-full w-full object-cover transition-transform duration-[1.2s] ease-out group-hover:scale-105"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0f3d31]/70 via-emerald-950/5 to-transparent"
                  />
                  <div className="absolute left-5 top-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-[#0f3d31]/70 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-md">
                    <span className="animate-dot-ping h-1.5 w-1.5 rounded-full bg-emerald-400" /> Human-reviewed
                  </div>
                  <div className="absolute inset-x-5 bottom-5 flex items-end justify-between gap-3">
                    <div className="rounded-2xl border border-white/15 bg-[#0f3d31]/75 px-4 py-3 backdrop-blur-md">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-200">
                        Approval gate
                      </p>
                      <p className="mt-1 text-[14px] font-semibold text-white">0 emails auto-sent</p>
                    </div>
                  </div>
                </div>

                <div className="animate-float-card absolute -bottom-8 -right-4 hidden w-44 overflow-hidden rounded-2xl border-4 border-white shadow-elevated sm:block lg:-right-10 lg:w-52">
                  <img
                    src="/images/team-collaboration.jpg"
                    alt="Two colleagues collaborating on a campaign at a shared desk"
                    width={1400}
                    height={933}
                    loading="lazy"
                    decoding="async"
                    className="aspect-[4/3] h-full w-full object-cover transition-transform duration-700 ease-out hover:scale-110"
                  />
                </div>
              </div>

              <div data-reveal style={revealDelay(120)}>
                <p className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/70 bg-emerald-50/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-800">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden /> Human in the loop
                </p>
                <h3 className="mt-4 text-balance text-[26px] font-semibold leading-tight tracking-[-0.03em] text-navy-950 sm:text-[32px]">
                  You see exactly what the AI saw — and what it couldn&apos;t verify.
                </h3>
                <p className="mt-4 text-[14.5px] leading-relaxed text-sage-600">
                  PartnerPulse never hides the reasoning behind a draft. Each review card shows the sourced evidence,
                  confidence score and missing-information warnings, so your team approves with context instead of
                  blind trust.
                </p>
                <ul className="mt-8 space-y-4">
                  {REVIEW_POINTS.map((point) => {
                    const Icon = point.icon;
                    return (
                      <li key={point.title} className="group flex gap-4">
                        <span className="icon-tile mt-0.5 transition-transform duration-300 group-hover:scale-110">
                          <Icon className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-[14px] font-semibold text-navy-950">{point.title}</p>
                          <p className="mt-1 text-[13px] leading-relaxed text-sage-600">{point.description}</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ── Features ─────────────────────────────────────────────────── */}
        <section id="features" className="scroll-mt-24 border-y border-sage-200/70 bg-sage-50/60 py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div data-reveal className="mx-auto max-w-3xl text-center">
              <p className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/70 bg-emerald-50/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-800">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden /> Every feature, included
              </p>
              <h2 className="mt-4 text-balance text-[30px] font-semibold leading-tight tracking-[-0.03em] text-navy-950 sm:text-[38px]">
                Everything you need to run evidence-led outreach.
              </h2>
              <p className="mt-4 text-[15px] leading-relaxed text-sage-600">
                PartnerPulse covers the entire journey — prospect data, grounded AI research, human review, paced
                sending, compliance, analytics, security and background automation.
              </p>
            </div>

            <div className="mt-14 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {FEATURE_GROUPS.map((group, index) => {
                const Icon = group.icon;
                return (
                  <article
                    key={group.title}
                    data-reveal
                    style={revealDelay((index % 3) * 70)}
                    className="group relative flex flex-col overflow-hidden rounded-2xl border border-sage-200/80 bg-white p-6 shadow-card transition-all duration-300 hover:-translate-y-1 hover:border-emerald-300/70 hover:shadow-elevated"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-0.5 origin-left scale-x-0 bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-300 transition-transform duration-500 group-hover:scale-x-100"
                    />
                    <div className="flex items-start gap-3.5">
                      <span className="icon-tile transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-110">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-navy-950">{group.title}</h3>
                        <p className="mt-1 text-[12.5px] leading-relaxed text-sage-500">{group.tagline}</p>
                      </div>
                    </div>
                    <ul className="mt-5 space-y-2.5 border-t border-sage-100 pt-5">
                      {group.items.map((item) => (
                        <li key={item} className="flex gap-2.5 text-[13px] leading-relaxed text-sage-700">
                          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/70 transition-colors duration-300 group-hover:bg-emerald-100">
                            <Check className="h-2.5 w-2.5" strokeWidth={3} />
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </article>
                );
              })}
            </div>

            <div data-reveal className="mt-14">
              <p className="text-center text-[11px] font-semibold uppercase tracking-[0.16em] text-sage-400">
                Works with your stack
              </p>
              <div className="marquee-track relative mt-4 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)]">
                <div className="animate-marquee flex w-max">
                  {[0, 1].map((copy) => (
                    <div
                      key={copy}
                      className="flex shrink-0 items-center gap-3 pr-3"
                      aria-hidden={copy === 1 ? true : undefined}
                    >
                      {INTEGRATIONS.map((name) => (
                        <span
                          key={name}
                          className="whitespace-nowrap rounded-full border border-sage-200/90 bg-white px-4 py-2 text-[12.5px] font-medium text-sage-700 shadow-sm transition-colors duration-300 hover:border-emerald-300 hover:text-emerald-800"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Analytics ────────────────────────────────────────────────── */}
        <section id="analytics" className="relative scroll-mt-24 overflow-hidden bg-white py-20 sm:py-24">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-40 top-1/2 h-[420px] w-[420px] -translate-y-1/2 rounded-full bg-emerald-400/[0.08] blur-[110px]"
          />
          <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
            <div className="grid items-center gap-12 lg:grid-cols-[0.95fr_1.05fr] lg:gap-16">
              <div data-reveal>
                <p className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/70 bg-emerald-50/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-800">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden /> Honest measurement
                </p>
                <h2 className="mt-4 text-balance text-[30px] font-semibold leading-tight tracking-[-0.03em] text-navy-950 sm:text-[38px]">
                  Numbers you can defend in a board meeting.
                </h2>
                <p className="mt-4 text-[15px] leading-relaxed text-sage-600">
                  Analytics are calculated from stored records, never estimated. You get the full outreach funnel,
                  reply sentiment and campaign performance without vanity metrics or hidden pixels.
                </p>

                <ul className="mt-8 space-y-4">
                  {ANALYTICS_POINTS.map((point) => {
                    const Icon = point.icon;
                    return (
                      <li key={point.title} className="group flex gap-4">
                        <span className="icon-tile mt-0.5 transition-transform duration-300 group-hover:scale-110">
                          <Icon className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-[14px] font-semibold text-navy-950">{point.title}</p>
                          <p className="mt-1 text-[13px] leading-relaxed text-sage-600">{point.description}</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <div className="mt-8 grid grid-cols-3 gap-3">
                  {[
                    { value: "14-day", label: "Sent vs replied trend" },
                    { value: "7–365", label: "Day reporting ranges" },
                    { value: "0", label: "Opens tracked" },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="surface-quiet px-4 py-3 transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-200 hover:bg-white hover:shadow-card"
                    >
                      <p className="text-[18px] font-semibold tracking-[-0.02em] text-emerald-700">{stat.value}</p>
                      <p className="mt-1 text-[11px] leading-snug text-sage-500">{stat.label}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div data-reveal style={revealDelay(140)} className="relative mx-auto w-full max-w-2xl lg:max-w-none">
                <div className="animate-float-slow">
                  <div className="group relative overflow-hidden rounded-[28px] border border-sage-200/80 bg-sage-100 shadow-elevated">
                    <img
                      src="/images/analytics-dashboard.jpg"
                      alt="A laptop displaying outreach analytics charts and campaign performance data"
                      width={1400}
                      height={997}
                      loading="lazy"
                      decoding="async"
                      className="aspect-[4/3] h-full w-full object-cover transition-transform duration-[1.2s] ease-out group-hover:scale-105"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#0f3d31]/45 via-transparent to-emerald-400/10"
                    />
                    <div className="absolute left-5 top-5 inline-flex items-center gap-2 rounded-full border border-white/25 bg-[#0f3d31]/70 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-md">
                      <BarChart3 className="h-3.5 w-3.5 text-emerald-200" /> Stored records only
                    </div>
                  </div>
                </div>

                <div className="animate-float-card absolute -right-3 top-10 hidden rounded-2xl border border-sage-200/80 bg-white/95 px-4 py-3 shadow-elevated backdrop-blur sm:block lg:-right-6">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-sage-400">Opens tracked</p>
                  <p className="mt-1 inline-flex items-center gap-2 text-[20px] font-semibold leading-none tracking-[-0.02em] text-navy-950">
                    0 <EyeOff className="h-4 w-4 text-emerald-600" />
                  </p>
                </div>

                <div className="animate-float-card-delayed absolute -bottom-6 -left-3 hidden items-center gap-3 rounded-2xl border border-sage-200/80 bg-white/95 px-4 py-3 shadow-elevated backdrop-blur sm:flex lg:-left-6">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/70">
                    <BadgeCheck className="h-4 w-4" />
                  </span>
                  <div className="leading-tight">
                    <p className="text-[11px] font-semibold text-navy-950">Reply rate per campaign</p>
                    <p className="text-[10px] text-sage-500">Positive replies tracked separately</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Guardrails ───────────────────────────────────────────────── */}
        <section
          id="guardrails"
          className="relative scroll-mt-24 overflow-hidden bg-gradient-to-br from-[#0b2f26] via-emerald-950 to-teal-950 py-20 text-white sm:py-24"
        >
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="absolute inset-0 grid-pattern-dark opacity-60" />
            <div className="animate-aurora absolute -left-24 top-0 h-80 w-80 rounded-full bg-emerald-400/20 blur-[110px]" />
            <div className="absolute -right-20 bottom-0 h-80 w-80 rounded-full bg-teal-400/10 blur-[110px]" />
          </div>

          <div className="relative z-10 mx-auto max-w-7xl px-5 sm:px-8">
            <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
              <div data-reveal>
                <p className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/25 bg-emerald-400/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-200">
                  <ShieldCheck className="h-3 w-3" /> Built-in guardrails
                </p>
                <h2 className="mt-4 text-balance text-[30px] font-semibold leading-tight tracking-[-0.03em] sm:text-[38px]">
                  Safe by design, not by afterthought.
                </h2>
                <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-emerald-50/75">
                  PartnerPulse is built around a simple invariant: nothing is auto-sent, and no email is generated
                  without verifiable research evidence. Limits, suppression and compliance run before every send.
                </p>
                <div className="mt-7 flex flex-wrap gap-2.5">
                  {["AES-256-GCM credentials", "Signed webhooks", "Role-based access", "Audit trail"].map((item) => (
                    <span
                      key={item}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-[11.5px] font-medium text-emerald-50/85"
                    >
                      <Check className="h-3 w-3 text-emerald-300" strokeWidth={3} /> {item}
                    </span>
                  ))}
                </div>
              </div>

              <div data-reveal style={revealDelay(140)} className="relative mx-auto w-full max-w-[450px]">
                <div className="pointer-events-none absolute -inset-6 rounded-[40px] bg-emerald-400/10 blur-3xl" />
                <div className="group relative overflow-hidden rounded-[28px] border border-white/10 bg-white/[0.04] p-2 shadow-ring backdrop-blur-xl">
                  <img
                    src="/images/safeguards-shield.svg"
                    alt="A glowing teal shield protecting email envelopes and encrypted data"
                    width={800}
                    height={640}
                    loading="lazy"
                    decoding="async"
                    className="w-full rounded-[22px] transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                  />
                </div>
                <div className="animate-float-card absolute -bottom-4 left-4 inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-emerald-950/90 px-3.5 py-2.5 shadow-[0_20px_50px_-24px_rgba(0,0,0,0.9)] backdrop-blur">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-200 ring-1 ring-inset ring-emerald-300/25">
                    <ShieldCheck className="h-4 w-4" />
                  </span>
                  <div className="leading-tight">
                    <p className="text-[11px] font-semibold text-white">Suppression re-checked</p>
                    <p className="text-[10px] text-emerald-100/60">Before every single send</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {GUARDRAILS.map((item, index) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    data-reveal
                    style={revealDelay((index % 3) * 80)}
                    className="group rounded-2xl border border-white/[0.08] bg-white/[0.04] p-5 backdrop-blur-sm transition-all duration-300 hover:-translate-y-1 hover:border-emerald-300/25 hover:bg-white/[0.07]"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-400/10 text-emerald-300 ring-1 ring-inset ring-emerald-300/20 transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-110">
                      <Icon className="h-4 w-4" />
                    </span>
                    <h3 className="mt-4 text-[15px] font-semibold text-white">{item.title}</h3>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-emerald-100/70">{item.description}</p>
                  </div>
                );
              })}
            </div>

            <div
              data-reveal
              className="mt-10 flex flex-col items-start gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-5 py-4 text-[12.5px] leading-relaxed text-emerald-100/75 sm:flex-row sm:items-center sm:justify-between"
            >
              <p className="inline-flex items-start gap-2">
                <UploadCloud className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                <span>
                  Provider ceilings enforced as a hard maximum: Gmail 400 emails / 24h · 80 per hour · 5s minimum
                  interval; Resend 500 emails / 24h · 100 per hour · 2s minimum interval.
                </span>
              </p>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-300/25 bg-emerald-400/10 px-3 py-1 text-[11px] font-semibold text-emerald-200">
                <Workflow className="h-3 w-3" /> Campaigns can only go lower
              </span>
            </div>
          </div>
        </section>

        {/* ── Final CTA ────────────────────────────────────────────────── */}
        <section className="bg-white py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div
              data-reveal
              className="relative overflow-hidden rounded-[28px] border border-emerald-900/40 bg-gradient-to-br from-[#0f3d31] via-emerald-800 to-teal-900 px-6 py-12 text-white shadow-[0_30px_70px_-32px_rgba(6,78,59,0.75)] sm:px-12 sm:py-14"
            >
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="absolute inset-0 grid-pattern-dark opacity-60" />
                <div className="animate-aurora absolute -right-16 -top-20 h-80 w-80 rounded-full bg-emerald-300/20 blur-3xl" />
                <div className="absolute -bottom-24 left-1/4 h-72 w-72 rounded-full bg-teal-950/40 blur-3xl" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/10 via-transparent to-white/[0.04]" />
              </div>

              <div className="relative z-10 flex flex-col items-start gap-8 lg:flex-row lg:items-center lg:justify-between">
                <div className="max-w-2xl">
                  <p className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-50/90">
                    <Activity className="h-3 w-3" /> Your workspace is ready
                  </p>
                  <h2 className="mt-4 text-balance text-[28px] font-semibold leading-tight tracking-[-0.03em] sm:text-[36px]">
                    Ready to run outreach with evidence behind every email?
                  </h2>
                  <p className="mt-3 text-[14.5px] leading-relaxed text-emerald-50/80">
                    Sign in to import prospects, run research, review grounded drafts and launch your first paced
                    campaign.
                  </p>
                </div>
                <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
                  <Button
                    asChild
                    variant="outline"
                    size="lg"
                    className="group h-12 border-0 bg-white px-6 text-[15px] text-emerald-900 shadow-lg shadow-emerald-950/25 transition-all duration-300 hover:-translate-y-0.5 hover:bg-emerald-50 hover:text-emerald-950"
                  >
                    <Link href={primaryHref}>
                      {primaryLabel}
                      <ArrowRight aria-hidden className="transition-transform duration-300 group-hover:translate-x-1" />
                    </Link>
                  </Button>
                  <a
                    href="#features"
                    className="inline-flex h-12 items-center justify-center rounded-xl border border-white/15 bg-white/10 px-6 text-[14px] font-semibold text-white transition-all duration-300 hover:-translate-y-0.5 hover:border-white/25 hover:bg-white/20"
                  >
                    Browse features
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer ─────────────────────────────────────────────────────── */}
      <footer className="relative overflow-hidden bg-gradient-to-br from-[#0b2f26] via-emerald-950 to-teal-950 text-white">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 grid-pattern-dark opacity-40" />
          <div className="absolute -right-24 -top-24 h-64 w-64 rounded-full bg-emerald-400/10 blur-3xl" />
        </div>
        <div className="relative mx-auto max-w-7xl px-5 py-10 sm:px-8">
          <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
            <div className="max-w-sm">
              <BrandMark variant="dark" />
              <p className="mt-4 text-[13px] leading-relaxed text-emerald-100/65">
                Research with care, send with consent. A research-led B2B outreach platform built for the
                BracketzLab team.
              </p>
            </div>
            <nav aria-label="Footer" className="grid grid-cols-2 gap-x-12 gap-y-2.5 text-[13px] sm:grid-cols-3">
              <a href="#workflow" className="text-emerald-100/70 transition-colors hover:text-emerald-200">
                How it works
              </a>
              <a href="#features" className="text-emerald-100/70 transition-colors hover:text-emerald-200">
                All features
              </a>
              <a href="#analytics" className="text-emerald-100/70 transition-colors hover:text-emerald-200">
                Analytics
              </a>
              <a href="#guardrails" className="text-emerald-100/70 transition-colors hover:text-emerald-200">
                Guardrails
              </a>
              <Link href={primaryHref} className="text-emerald-100/70 transition-colors hover:text-emerald-200">
                {session ? "Open workspace" : "Login"}
              </Link>
            </nav>
          </div>
          <div className="mt-8 flex flex-col gap-2 border-t border-white/10 pt-6 text-[11px] text-emerald-100/50 sm:flex-row sm:items-center sm:justify-between">
            <span>© {year} BracketzLab · PartnerPulse</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" aria-hidden /> Compliance-first · No opens tracked
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
