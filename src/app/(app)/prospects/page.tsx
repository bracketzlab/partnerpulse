import type { Metadata } from "next";
import Link from "next/link";
import { Download, Plus, Upload, Users } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { listProspects, parseProspectFilters } from "@/lib/prospects/query";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ProspectsTable, type ProspectRow } from "./prospects-table";
import { ProspectFormDialog } from "./prospect-form-dialog";
import { PROSPECT_STATUS_LABELS, PRIORITY_LABELS } from "@/lib/constants";

export const metadata: Metadata = { title: "Prospects" };
export const dynamic = "force-dynamic";

export default async function ProspectsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireUser();
  const params = await searchParams;
  const filters = parseProspectFilters(params);
  const page = Math.max(1, Number(Array.isArray(params.page) ? params.page[0] : params.page || 1) || 1);
  const result = await listProspects({
    organizationId: session.user.organizationId,
    filters,
    page,
    pageSize: 25,
  });

  const rows: ProspectRow[] = result.prospects.map((prospect) => ({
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
    createdByUserId: prospect.createdByUserId,
    status: prospect.status,
    createdAt: prospect.createdAt.toISOString(),
    lastResearchedAt: prospect.lastResearchedAt?.toISOString() ?? null,
    research: prospect.research[0]
      ? {
          status: prospect.research[0].status,
          confidence: prospect.research[0].confidence,
          needsManualReview: prospect.research[0].needsManualReview,
        }
      : null,
    draft: prospect.drafts[0]
      ? {
          id: prospect.drafts[0].id,
          status: prospect.drafts[0].status,
          subject: prospect.drafts[0].subject,
          version: prospect.drafts[0].version,
          confidenceScore: prospect.drafts[0].confidenceScore,
        }
      : null,
  }));

  const exportParams = new URLSearchParams();
  if (filters.q) exportParams.set("q", filters.q);
  if (filters.status) exportParams.set("status", filters.status);
  if (filters.priority) exportParams.set("priority", filters.priority);
  if (filters.industry) exportParams.set("industry", filters.industry);
  if (filters.country) exportParams.set("country", filters.country);
  if (filters.sort) exportParams.set("sort", filters.sort);
  const exportHref = `/api/prospects/export${exportParams.size ? `?${exportParams.toString()}` : ""}`;

  const pageHref = (target: number) => {
    const sp = new URLSearchParams();
    if (filters.q) sp.set("q", filters.q);
    if (filters.status) sp.set("status", filters.status);
    if (filters.priority) sp.set("priority", filters.priority);
    if (filters.industry) sp.set("industry", filters.industry);
    if (filters.country) sp.set("country", filters.country);
    if (filters.sort) sp.set("sort", filters.sort);
    if (target > 1) sp.set("page", String(target));
    const qs = sp.toString();
    return `/prospects${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Pipeline"
        title="Prospects"
        description="Every company you have imported or added, with research and email status at a glance. Select prospects to queue research or generate emails."
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <a href={exportHref}>
                <Download className="mr-1.5 h-4 w-4" /> Export CSV
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/import">
                <Upload className="mr-1.5 h-4 w-4" /> Import file
              </Link>
            </Button>
            <ProspectFormDialog
              trigger={
                <Button size="sm">
                  <Plus className="mr-1.5 h-4 w-4" /> Add prospect
                </Button>
              }
            />
          </>
        }
      />

      <form method="get" className="mb-5 rounded-2xl border border-sage-200/80 bg-gradient-to-b from-white to-sage-50/40 p-4 shadow-card">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr_auto]">
          <label className="relative block">
            <span className="sr-only">Search prospects</span>
            <input
              type="search"
              name="q"
              defaultValue={filters.q}
              placeholder="Search company, contact, email, industry…"
              className="h-9 w-full rounded-xl border border-sage-200 bg-white px-3.5 text-sm text-navy-950 shadow-[inset_0_1px_2px_rgba(10,22,38,0.03)] transition hover:border-sage-300 placeholder:text-sage-400 focus-visible:border-emerald-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/10"
            />
          </label>
          <select
            name="status"
            defaultValue={filters.status}
            aria-label="Filter by status"
            className="h-9 w-full rounded-xl border border-sage-200 bg-white px-2.5 text-sm text-navy-950 shadow-[inset_0_1px_2px_rgba(10,22,38,0.03)] transition hover:border-sage-300 focus-visible:border-emerald-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/10"
          >
            <option value="">All statuses</option>
            {Object.entries(PROSPECT_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select
            name="priority"
            defaultValue={filters.priority}
            aria-label="Filter by priority"
            className="h-9 w-full rounded-xl border border-sage-200 bg-white px-2.5 text-sm text-navy-950 shadow-[inset_0_1px_2px_rgba(10,22,38,0.03)] transition hover:border-sage-300 focus-visible:border-emerald-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/10"
          >
            <option value="">All priorities</option>
            {Object.entries(PRIORITY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select
            name="industry"
            defaultValue={filters.industry}
            aria-label="Filter by industry"
            className="h-9 w-full rounded-xl border border-sage-200 bg-white px-2.5 text-sm text-navy-950 shadow-[inset_0_1px_2px_rgba(10,22,38,0.03)] transition hover:border-sage-300 focus-visible:border-emerald-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/10"
          >
            <option value="">All industries</option>
            {result.industries.map((industry) => (
              <option key={industry} value={industry}>
                {industry}
              </option>
            ))}
          </select>
          <select
            name="sort"
            defaultValue={filters.sort}
            aria-label="Sort prospects"
            className="h-9 w-full rounded-xl border border-sage-200 bg-white px-2.5 text-sm text-navy-950 shadow-[inset_0_1px_2px_rgba(10,22,38,0.03)] transition hover:border-sage-300 focus-visible:border-emerald-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/10"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="company_asc">Company A–Z</option>
            <option value="company_desc">Company Z–A</option>
            <option value="recently_researched">Recently researched</option>
          </select>
          <div className="flex gap-2">
            <Button type="submit" size="sm" className="h-9 flex-1 lg:flex-none">
              Filter
            </Button>
            {filters.q || filters.status || filters.priority || filters.industry || filters.country ? (
              <Button asChild variant="ghost" size="sm" className="h-9">
                <Link href="/prospects">Clear</Link>
              </Button>
            ) : null}
          </div>
        </div>
      </form>

      {rows.length === 0 ? (
        <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed border-sage-300/80 bg-white/70 px-6 py-16 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
          <div aria-hidden className="pointer-events-none absolute -top-16 left-1/2 h-40 w-40 -translate-x-1/2 rounded-full bg-emerald-400/10 blur-3xl" />
          <span className="relative mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-50 to-emerald-100/70 text-emerald-700 ring-1 ring-emerald-200/60">
            <Users className="h-6 w-6" />
          </span>
          <h2 className="relative text-[17px] font-semibold tracking-[-0.015em] text-navy-950">
            {result.total === 0 ? "No prospects yet" : "No prospects match these filters"}
          </h2>
          <p className="relative mt-1.5 max-w-md text-sm leading-relaxed text-sage-500">
            {result.total === 0
              ? "Import an Excel or CSV file, or add a prospect manually to get started. Incomplete rows are kept so you can enrich them later."
              : "Try clearing filters or searching for a different company, industry or contact."}
          </p>
          <div className="relative mt-5 flex gap-2">
            {result.total === 0 ? (
              <>
                <Button asChild size="sm">
                  <Link href="/import">Import prospects</Link>
                </Button>
              </>
            ) : (
              <Button asChild size="sm" variant="outline">
                <Link href="/prospects">Clear filters</Link>
              </Button>
            )}
          </div>
        </div>
      ) : (
        <ProspectsTable rows={rows} total={result.total} currentUserId={session.user.id} />
      )}

      {result.totalPages > 1 ? (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sage-200/70 bg-white/80 px-4 py-3 text-sm text-sage-600 shadow-card backdrop-blur">
          <p>
            Showing {(result.page - 1) * result.pageSize + 1}–{Math.min(result.page * result.pageSize, result.total)} of{" "}
            {result.total}
          </p>
          <div className="flex items-center gap-2">
            {result.page > 1 ? (
              <Button asChild variant="outline" size="sm">
                <Link href={pageHref(result.page - 1)}>Previous</Link>
              </Button>
            ) : (
              <Button variant="outline" size="sm" disabled>
                Previous
              </Button>
            )}
            <span className="px-2 text-xs text-sage-500">
              Page {result.page} of {result.totalPages}
            </span>
            {result.page < result.totalPages ? (
              <Button asChild variant="outline" size="sm">
                <Link href={pageHref(result.page + 1)}>Next</Link>
              </Button>
            ) : (
              <Button variant="outline" size="sm" disabled>
                Next
              </Button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
