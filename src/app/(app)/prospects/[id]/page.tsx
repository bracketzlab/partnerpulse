import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  ExternalLink,
  FileText,
  Globe,
  Mail,
  MapPin,
  MessageSquareReply,
  Sparkles,
  User,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { ProspectStatusBadge, PriorityBadge, ResearchStatusBadge, DraftStatusBadge, RecipientStatusBadge, ReplySentimentBadge } from "@/components/status-badges";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatDate, formatDateTime, formatRelative } from "@/lib/format";
import { emailStyleLabel } from "@/lib/constants";
import { ProspectDetailActions } from "./prospect-actions";
import { ProspectFormDialog } from "../prospect-form-dialog";

export const metadata: Metadata = { title: "Prospect" };
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

function parseArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[120px_1fr] items-baseline gap-3 py-2.5 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="min-w-0 break-words text-navy-900">{children}</dd>
    </div>
  );
}

function safeHost(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

export default async function ProspectDetailPage({ params }: RouteContext) {
  const session = await requireUser();
  const organizationId = session.user.organizationId;
  const { id } = await params;

  const prospect = await prisma.prospect.findFirst({
    where: { id, organizationId },
    include: {
      importBatch: { select: { filename: true, createdAt: true } },
      createdBy: { select: { name: true } },
      research: { orderBy: { createdAt: "desc" }, take: 5 },
      drafts: {
        orderBy: [{ version: "desc" }],
        take: 12,
      },
      campaignRecipients: {
        orderBy: { createdAt: "desc" },
        take: 10,
        include: {
          campaign: { select: { id: true, name: true, status: true } },
        },
      },
      emailEvents: { orderBy: { occurredAt: "desc" }, take: 12 },
      activityLogs: { orderBy: { createdAt: "desc" }, take: 12, include: { user: { select: { name: true } } } },
    },
  });
  if (!prospect) notFound();
  const canEdit = prospect.createdByUserId === session.user.id;

  const latestResearch = prospect.research[0] ?? null;
  const evidence = latestResearch ? parseArray<{ claim: string; sourceUrl?: string | null; sourceTitle?: string | null }>(latestResearch.evidence) : [];
  const sources = latestResearch ? parseArray<{ title?: string; url?: string }>(latestResearch.sources) : [];
  const opportunities = latestResearch ? parseArray<{ area: string; rationale: string; evidence: string }>(latestResearch.technologyOpportunities) : [];
  const missingInfo = latestResearch ? parseArray<string>(latestResearch.missingInformation) : [];
  const customFields =
    prospect.customFields && typeof prospect.customFields === "object" && !Array.isArray(prospect.customFields)
      ? (prospect.customFields as Record<string, unknown>)
      : {};

  const editable = {
    id: prospect.id,
    companyName: prospect.companyName,
    contactName: prospect.contactName,
    decisionMakerRole: prospect.decisionMakerRole,
    email: prospect.email,
    website: prospect.website,
    linkedinUrl: prospect.linkedinUrl,
    country: prospect.country,
    industry: prospect.industry,
    companySize: prospect.companySize,
    opportunity: prospect.opportunity,
    businessEvidence: prospect.businessEvidence,
    researchSource: prospect.researchSource,
    priority: prospect.priority,
    notes: prospect.notes,
  };

  return (
    <div className="animate-fade-up">
      <div className="mb-4">
        <Link href="/prospects" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-teal-700">
          <ArrowLeft className="h-3.5 w-3.5" /> All prospects
        </Link>
      </div>

      <div className="relative mb-6 flex flex-col gap-4 overflow-hidden rounded-2xl border border-slate-200/80 bg-gradient-to-br from-white via-white to-teal-50/40 p-5 shadow-card lg:flex-row lg:items-start lg:justify-between">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-teal-400/10 blur-3xl" />
        <div className="relative min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.025em] text-navy-950 sm:text-[30px]">{prospect.companyName}</h1>
            <ProspectStatusBadge status={prospect.status} />
            <PriorityBadge priority={prospect.priority} />
          </div>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <User className="h-3.5 w-3.5" /> {prospect.contactName || "No verified contact name"}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5" /> {prospect.email || "No email yet"}
            </span>
            {prospect.country || prospect.industry ? (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" /> {[prospect.industry, prospect.country].filter(Boolean).join(" · ")}
              </span>
            ) : null}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Added {formatDate(prospect.createdAt)}
            {prospect.createdBy ? ` by ${prospect.createdBy.name}` : ""}
            {prospect.importBatch ? ` via ${prospect.importBatch.filename}` : " manually"}
            {prospect.lastResearchedAt ? ` · Researched ${formatRelative(prospect.lastResearchedAt)}` : ""}
          </p>
        </div>
        <div className="relative flex flex-wrap items-center gap-2">
          {canEdit ? (
            <ProspectFormDialog
              prospect={editable}
              trigger={
                <Button variant="outline" size="sm">
                  Edit details
                </Button>
              }
            />
          ) : null}
          <ProspectDetailActions prospectId={prospect.id} status={prospect.status} email={prospect.email} />
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-100"><Building2 className="h-3.5 w-3.5" /></span> Company & contact
              </CardTitle>
              <CardDescription>Imported and manually supplied fields. Imported hints are treated as unverified until research confirms them.</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="divide-y divide-slate-100">
                <DetailRow label="Contact name">
                  {prospect.contactName || <span className="text-slate-400">Not provided — emails will greet the team</span>}
                </DetailRow>
                <DetailRow label="Target role">
                  {prospect.decisionMakerRole || <span className="text-slate-400">Not provided</span>}
                  <span className="ml-2 text-[11px] text-slate-400">(unverified target)</span>
                </DetailRow>
                <DetailRow label="Email">
                  {prospect.email ? <span className="font-medium">{prospect.email}</span> : <span className="text-slate-400">Missing — add before generating emails</span>}
                </DetailRow>
                <DetailRow label="Website">
                  {prospect.website ? (
                    <a href={prospect.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-teal-700 hover:underline">
                      <Globe className="h-3.5 w-3.5" /> {safeHost(prospect.website)}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <span className="text-slate-400">No website provided</span>
                  )}
                </DetailRow>
                <DetailRow label="LinkedIn">
                  {prospect.linkedinUrl ? (
                    <a href={prospect.linkedinUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 break-all text-teal-700 hover:underline">
                      {prospect.linkedinUrl} <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </DetailRow>
                <DetailRow label="Industry">{prospect.industry || "—"}</DetailRow>
                <DetailRow label="Country">{prospect.country || "—"}</DetailRow>
                <DetailRow label="Company size">{prospect.companySize || "—"}</DetailRow>
                <DetailRow label="Research source">
                  {prospect.researchSource ? (
                    <span className="break-all">{prospect.researchSource}</span>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </DetailRow>
                <DetailRow label="Notes">{prospect.notes || <span className="text-slate-400">—</span>}</DetailRow>
                {prospect.opportunity ? (
                  <DetailRow label="Opportunity hint">
                    <span className="whitespace-pre-wrap">{prospect.opportunity}</span>
                  </DetailRow>
                ) : null}
                {prospect.businessEvidence ? (
                  <DetailRow label="Evidence hint">
                    <span className="whitespace-pre-wrap">{prospect.businessEvidence}</span>
                  </DetailRow>
                ) : null}
                {Object.keys(customFields).length > 0 ? (
                  <DetailRow label="Custom fields">
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(customFields).map(([key, value]) => (
                        <Badge key={key} variant="outline">
                          {key}: {String(value)}
                        </Badge>
                      ))}
                    </div>
                  </DetailRow>
                ) : null}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-start justify-between space-y-0">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-100"><Sparkles className="h-3.5 w-3.5" /></span> AI research
                </CardTitle>
                <CardDescription>
                  {latestResearch
                    ? `Latest attempt ${formatDateTime(latestResearch.createdAt)}`
                    : "No research has been run for this prospect yet."}
                </CardDescription>
              </div>
              {latestResearch ? <ResearchStatusBadge status={latestResearch.status} /> : null}
            </CardHeader>
            <CardContent>
              {!latestResearch ? (
                <div className="rounded-xl border border-dashed border-slate-300/80 bg-slate-50/50 p-5 text-center">
                  <p className="text-sm font-medium text-navy-900">Research grounds every email</p>
                  <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                    Add a website or research notes, then run research. Without independently verifiable evidence, the record is
                    sent to manual review and no email is generated automatically.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {latestResearch.status === "COMPLETED" || latestResearch.status === "NEEDS_REVIEW" ? (
                    <>
                      {latestResearch.status === "NEEDS_REVIEW" || latestResearch.needsManualReview ? (
                        <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-3 text-[13px] leading-relaxed text-amber-900">
                          <strong>Manual review needed.</strong>{" "}
                          {latestResearch.needsManualReview
                            ? "This research needs a human check before automatic email personalisation. Add a public website or verifiable research notes and rerun research."
                            : "The AI flagged this research for a human check before it is used in outreach."}
                        </div>
                      ) : null}

                      <div className="grid gap-3 sm:grid-cols-3">
                        <div className="rounded-xl border border-slate-200/60 bg-gradient-to-b from-slate-50/90 to-white p-3">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">Confidence</p>
                          <p className="mt-1 text-xl font-semibold text-navy-950">{latestResearch.confidence}%</p>
                        </div>
                        <div className="rounded-xl border border-slate-200/60 bg-gradient-to-b from-slate-50/90 to-white p-3">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">Evidence items</p>
                          <p className="mt-1 text-xl font-semibold text-navy-950">{evidence.length}</p>
                        </div>
                        <div className="rounded-xl border border-slate-200/60 bg-gradient-to-b from-slate-50/90 to-white p-3">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">Provider / model</p>
                          <p className="mt-1 truncate text-xs font-medium text-navy-900" title={`${latestResearch.provider || "—"} / ${latestResearch.model || "—"}`}>
                            {latestResearch.provider === "mock" ? "Mock demo provider" : latestResearch.provider || "—"}
                            <span className="block truncate text-[11px] font-normal text-slate-500">{latestResearch.model || ""}</span>
                          </p>
                        </div>
                      </div>

                      {latestResearch.companySummary ? (
                        <div>
                          <h4 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Company summary</h4>
                          <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-navy-900">{latestResearch.companySummary}</p>
                        </div>
                      ) : null}
                      {latestResearch.businessModel ? (
                        <div>
                          <h4 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Business model</h4>
                          <p className="mt-1 text-sm leading-relaxed text-navy-900">{latestResearch.businessModel}</p>
                        </div>
                      ) : null}
                      {latestResearch.operationalSignals && parseArray<string>(latestResearch.operationalSignals).length > 0 ? (
                        <div>
                          <h4 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Operational signals</h4>
                          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm leading-relaxed text-navy-900">
                            {parseArray<string>(latestResearch.operationalSignals).map((signal, index) => (
                              <li key={index}>{signal}</li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                      {opportunities.length > 0 ? (
                        <div>
                          <h4 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Technology opportunities to explore</h4>
                          <div className="mt-2 space-y-2">
                            {opportunities.map((opportunity, index) => (
                              <div key={index} className="rounded-xl border border-slate-200/70 bg-gradient-to-b from-white to-slate-50/40 p-3">
                                <p className="text-sm font-medium text-navy-950">{opportunity.area}</p>
                                <p className="mt-1 text-[13px] leading-relaxed text-slate-600">{opportunity.rationale}</p>
                                <p className="mt-1.5 border-t border-slate-100 pt-1.5 text-xs leading-relaxed text-slate-500">
                                  Evidence: {opportunity.evidence}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}
                      {evidence.length > 0 ? (
                        <div>
                          <h4 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Evidence used by research</h4>
                          <ul className="mt-2 space-y-2">
                            {evidence.map((item, index) => (
                              <li key={index} className="rounded-xl border border-slate-200/60 bg-slate-50/50 p-3 text-[13px] leading-relaxed text-navy-900">
                                {item.claim}
                                {item.sourceUrl ? (
                                  <a
                                    href={item.sourceUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="mt-1 flex items-center gap-1 break-all text-xs text-teal-700 hover:underline"
                                  >
                                    <ExternalLink className="h-3 w-3 shrink-0" /> {item.sourceTitle || item.sourceUrl}
                                  </a>
                                ) : null}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : (
                        <p className="rounded-xl border border-slate-200/60 bg-slate-50/70 p-3 text-xs text-slate-500">No verifiable evidence recorded in this research.</p>
                      )}
                      {latestResearch.bracketsLabFit ? (
                        <div>
                          <h4 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">BracketzLab fit</h4>
                          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-navy-900">{latestResearch.bracketsLabFit}</p>
                        </div>
                      ) : null}
                      {missingInfo.length > 0 ? (
                        <div className="rounded-xl border border-amber-200/70 bg-amber-50/60 p-3">
                          <h4 className="text-xs font-semibold uppercase tracking-wide text-amber-800">Missing information / warnings</h4>
                          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-amber-900">
                            {missingInfo.map((item, index) => (
                              <li key={index}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                      {latestResearch.reasoning ? (
                        <details className="rounded-xl border border-slate-200/70 bg-gradient-to-b from-white to-slate-50/40 p-3">
                          <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-slate-500">Research reasoning</summary>
                          <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-slate-600">{latestResearch.reasoning}</p>
                        </details>
                      ) : null}
                      {sources.length > 0 ? (
                        <p className="text-xs text-slate-500">
                          Sources:{" "}
                          {sources.map((source, index) => (
                            <span key={index}>
                              {index > 0 ? " · " : ""}
                              {source.url ? (
                                <a href={source.url} target="_blank" rel="noreferrer" className="text-teal-700 hover:underline">
                                  {source.title || source.url}
                                </a>
                              ) : (
                                source.title || "Source"
                              )}
                            </span>
                          ))}
                        </p>
                      ) : null}
                    </>
                  ) : latestResearch.status === "FAILED" ? (
                    <div className="rounded-xl border border-rose-200/80 bg-rose-50/70 p-3 text-[13px] leading-relaxed text-rose-800">
                      <strong>Research failed.</strong> {latestResearch.error || "An unexpected error occurred. Try running research again."}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-sky-200/70 bg-sky-50/60 p-3 text-[13px] text-sky-800">
                      Research is {latestResearch.status.toLowerCase().replace(/_/g, " ")}. Refresh in a moment or ask the worker to process the queue.
                    </div>
                  )}

                  {prospect.research.length > 1 ? (
                    <details>
                      <summary className="cursor-pointer text-xs font-medium text-slate-500 hover:text-teal-700">
                        Earlier research attempts ({prospect.research.length - 1})
                      </summary>
                      <ul className="mt-2 space-y-1.5">
                        {prospect.research.slice(1).map((item) => (
                          <li key={item.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/60 px-3 py-2 text-xs text-slate-600">
                            <span>{formatDateTime(item.createdAt)} · {item.provider || "—"}</span>
                            <span className="flex items-center gap-2">
                              <span>{item.confidence}%</span>
                              <ResearchStatusBadge status={item.status} />
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-100"><FileText className="h-3.5 w-3.5" /></span> Email drafts
              </CardTitle>
              <CardDescription>
                Drafts are only generated from completed research. Approved drafts stay in this list until regenerated or rejected.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {prospect.drafts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300/80 bg-slate-50/40 p-5 text-center text-sm text-slate-500">
                  No email drafts yet.
                  <div className="mt-2">
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/email-generator?prospect=${prospect.id}`}>Open Email Generator</Link>
                    </Button>
                  </div>
                </div>
              ) : (
                <ul className="space-y-3">
                  {prospect.drafts.map((draft) => {
                    const usedEvidence = parseArray<{ claim: string; sourceUrl?: string | null }>(draft.evidenceUsed);
                    const warnings = parseArray<string>(draft.missingInfoWarnings);
                    return (
                      <li key={draft.id} className={`rounded-xl border p-4 ${draft.isCurrent ? "border-slate-200 bg-white" : "border-slate-100 bg-slate-50/60 opacity-80"}`}>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-navy-950">{draft.subject}</p>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              v{draft.version} · {emailStyleLabel(draft.style)} · {formatDateTime(draft.createdAt)}
                              {!draft.isCurrent ? " · superseded" : ""}
                              {draft.approvedAt ? ` · approved ${formatDateTime(draft.approvedAt)}` : ""}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {draft.isCurrent ? <Badge variant="outline">Current</Badge> : null}
                            <DraftStatusBadge status={draft.status} />
                          </div>
                        </div>
                        <pre className="mt-3 max-h-44 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200/60 bg-slate-50/70 p-3.5 font-sans text-[13px] leading-relaxed text-navy-900 scrollbar-thin">
                          {draft.body}
                        </pre>
                        <div className="mt-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
                          <div>
                            <p className="font-medium text-slate-500">Confidence: {draft.confidenceScore}%</p>
                            {draft.reasoning ? <p className="mt-1 leading-relaxed">{draft.reasoning}</p> : null}
                          </div>
                          <div>
                            {usedEvidence.length > 0 ? (
                              <>
                                <p className="font-medium text-slate-500">Evidence referenced</p>
                                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                                  {usedEvidence.map((item, index) => (
                                    <li key={index}>{item.claim}</li>
                                  ))}
                                </ul>
                              </>
                            ) : null}
                            {warnings.length > 0 ? (
                              <p className="mt-1.5 text-amber-800">Warnings: {warnings.join(" · ")}</p>
                            ) : null}
                          </div>
                        </div>
                        {draft.rejectionReason ? (
                          <p className="mt-2 rounded-xl border border-rose-200/70 bg-rose-50/80 px-3 py-2 text-xs text-rose-700">Rejected: {draft.rejectionReason}</p>
                        ) : null}
                        {draft.isCurrent ? (
                          <div className="mt-3 flex flex-wrap gap-2">
                            <Button asChild size="sm" variant="outline">
                              <Link href={`/email-generator?draft=${draft.id}`}>Review & edit</Link>
                            </Button>
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-100"><MessageSquareReply className="h-3.5 w-3.5" /></span> Outreach history
              </CardTitle>
              <CardDescription>Campaign emails sent to this prospect and their latest delivery state.</CardDescription>
            </CardHeader>
            <CardContent>
              {prospect.campaignRecipients.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300/80 bg-slate-50/40 p-4 text-center text-sm text-slate-500">
                  This prospect has not been added to a campaign yet.
                </p>
              ) : (
                <ul className="space-y-3">
                  {prospect.campaignRecipients.map((recipient) => (
                    <li key={recipient.id} className="rounded-xl border border-slate-200/70 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link href={`/campaigns/${recipient.campaign.id}`} className="text-sm font-medium text-navy-950 hover:text-teal-700 hover:underline">
                          {recipient.campaign.name}
                        </Link>
                        <RecipientStatusBadge status={recipient.status} />
                      </div>
                      <p className="mt-1 truncate text-xs text-slate-500">{recipient.subject}</p>
                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
                        {recipient.scheduledAt ? <span>Scheduled {formatDateTime(recipient.scheduledAt)}</span> : null}
                        {recipient.sentAt ? <span>Sent {formatDateTime(recipient.sentAt)}</span> : null}
                        {recipient.deliveredAt ? <span>Delivered {formatDateTime(recipient.deliveredAt)}</span> : null}
                        {recipient.repliedAt ? <span>Replied {formatDateTime(recipient.repliedAt)}</span> : null}
                      </div>
                      {recipient.replySentiment && recipient.replySentiment !== "UNKNOWN" ? (
                        <div className="mt-2 flex items-start gap-2">
                          <ReplySentimentBadge sentiment={recipient.replySentiment} />
                          {recipient.replyExcerpt ? (
                            <p className="text-xs italic leading-relaxed text-slate-600">“{recipient.replyExcerpt}”</p>
                          ) : null}
                        </div>
                      ) : null}
                      {recipient.failureReason ? (
                        <p className="mt-2 rounded-md bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">{recipient.failureReason}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Tracking events</CardTitle>
              <CardDescription>Provider webhooks and mailbox checks for this prospect. Opens are not tracked.</CardDescription>
            </CardHeader>
            <CardContent>
              {prospect.emailEvents.length === 0 ? (
                <p className="text-sm text-slate-500">No delivery events recorded yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100 text-sm">
                  {prospect.emailEvents.map((event) => (
                    <li key={event.id} className="flex items-start justify-between gap-3 py-2">
                      <div>
                        <p className="font-medium text-navy-900">{event.type.toLowerCase().replace(/_/g, " ")}</p>
                        <p className="text-xs text-slate-500">{event.provider === "GMAIL" ? "Gmail" : event.provider === "RESEND" ? "Resend" : "SMTP"} · {formatDateTime(event.occurredAt)}</p>
                      </div>
                      <Badge variant="outline">{event.type}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Activity</CardTitle>
              <CardDescription>Who did what and when.</CardDescription>
            </CardHeader>
            <CardContent>
              {prospect.activityLogs.length === 0 ? (
                <p className="text-sm text-slate-500">No activity recorded yet.</p>
              ) : (
                <ol className="relative space-y-4 border-l border-slate-200 pl-4">
                  {prospect.activityLogs.map((item) => (
                    <li key={item.id} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full border-2 border-white bg-teal-500" />
                      <p className="text-[13px] leading-snug text-navy-900">{item.description}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {item.user?.name ? `${item.user.name} · ` : ""}
                        {formatRelative(item.createdAt)}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
