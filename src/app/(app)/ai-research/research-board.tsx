"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Clock, ExternalLink, Globe, RefreshCw, Search, Sparkles, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ResearchStatusBadge, PriorityBadge, ProspectStatusBadge } from "@/components/status-badges";
import { MAX_BULK_RESEARCH } from "@/lib/constants";
import { postJson, errorMessage } from "@/lib/client-api";
import { formatRelative } from "@/lib/format";

export interface ResearchProspectRow {
  id: string;
  companyName: string;
  contactName: string | null;
  email: string | null;
  website: string | null;
  industry: string | null;
  country: string | null;
  priority: string;
  status: string;
  latestResearch: {
    status: string;
    confidence: number;
    needsManualReview: boolean;
    error: string | null;
    createdAt: string;
    completedAt: string | null;
    provider: string | null;
    reasoning: string | null;
  } | null;
}

type FilterKey = "all" | "not_researched" | "completed" | "needs_review" | "in_progress" | "failed";

const BLOCKED = new Set(["UNSUBSCRIBED", "BOUNCED", "ARCHIVED"]);

function filterOf(row: ResearchProspectRow): Exclude<FilterKey, "all"> {
  const status = row.latestResearch?.status;
  if (!status) return "not_researched";
  if (status === "COMPLETED") return "completed";
  if (status === "NEEDS_REVIEW") return "needs_review";
  if (status === "FAILED") return "failed";
  return "in_progress";
}

function hostOf(url: string | null) {
  if (!url) return null;
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

export function ResearchBoard({
  prospects,
  provider,
  openAiConfigured,
}: {
  prospects: ResearchProspectRow[];
  provider: "openai" | "mock";
  openAiConfigured: boolean;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<FilterKey>("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [batchWorking, setBatchWorking] = useState(false);
  const [singleWorking, setSingleWorking] = useState<string | null>(null);
  const [pollUntil, setPollUntil] = useState<number | null>(null);

  const counts = useMemo(() => {
    const base: Record<FilterKey, number> = {
      all: prospects.length,
      not_researched: 0,
      completed: 0,
      needs_review: 0,
      in_progress: 0,
      failed: 0,
    };
    for (const row of prospects) base[filterOf(row)] += 1;
    return base;
  }, [prospects]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return prospects.filter((row) => {
      if (filter !== "all" && filterOf(row) !== filter) return false;
      if (!q) return true;
      return [row.companyName, row.contactName, row.email, row.industry, row.country]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q));
    });
  }, [prospects, filter, search]);

  const eligibleVisible = useMemo(() => visible.filter((row) => !BLOCKED.has(row.status)), [visible]);
  const selectedEligible = useMemo(
    () => eligibleVisible.filter((row) => selected.has(row.id)).map((row) => row.id),
    [eligibleVisible, selected],
  );
  const overLimit = selectedEligible.length > MAX_BULK_RESEARCH;
  const allSelected = eligibleVisible.length > 0 && eligibleVisible.every((row) => selected.has(row.id));

  useEffect(() => {
    setSelected((previous) => {
      const visibleIds = new Set(prospects.map((row) => row.id));
      const next = new Set(Array.from(previous).filter((id) => visibleIds.has(id)));
      return next.size === previous.size ? previous : next;
    });
  }, [prospects]);

  // While queued work is being processed, keep refreshing the server component for a short window.
  useEffect(() => {
    if (!pollUntil) return;
    if (Date.now() > pollUntil) {
      setPollUntil(null);
      return;
    }
    const timer = setInterval(() => {
      if (Date.now() > pollUntil) {
        setPollUntil(null);
        return;
      }
      router.refresh();
    }, 3500);
    return () => clearInterval(timer);
  }, [pollUntil, router]);

  function toggle(id: string) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected((previous) => {
      if (allSelected) {
        const next = new Set(previous);
        for (const row of eligibleVisible) next.delete(row.id);
        return next;
      }
      const next = new Set(previous);
      for (const row of eligibleVisible.slice(0, MAX_BULK_RESEARCH)) next.add(row.id);
      return next;
    });
  }

  async function runBatch() {
    if (!selectedEligible.length) return;
    if (overLimit) {
      toast.error(`Select up to ${MAX_BULK_RESEARCH} prospects per batch.`);
      return;
    }
    setBatchWorking(true);
    try {
      const result = await postJson<{ queued: number; message?: string }>("/api/research/batch", {
        prospectIds: selectedEligible,
      });
      if (result.queued > 0) {
        toast.success(`${result.queued} prospect${result.queued === 1 ? "" : "s"} queued for research. Results will appear here as they finish.`);
        setPollUntil(Date.now() + 25_000);
      } else {
        toast.info(result.message || "No eligible prospects selected.");
      }
      setSelected(new Set());
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, "Could not queue research."));
    } finally {
      setBatchWorking(false);
    }
  }

  async function runSingle(row: ResearchProspectRow) {
    setSingleWorking(row.id);
    try {
      const result = await postJson<{ research: { status: string; needsManualReview?: boolean } }>(
        `/api/prospects/${row.id}/research`,
      );
      if (result.research.status === "COMPLETED" && !result.research.needsManualReview) {
        toast.success(`Research completed for ${row.companyName}.`);
      } else if (result.research.status === "NEEDS_REVIEW") {
        toast.warning(`${row.companyName} needs manual review — there was not enough verifiable evidence.`);
      } else {
        toast.info(`Research finished for ${row.companyName}.`);
      }
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, `Research failed for ${row.companyName}.`));
      router.refresh();
    } finally {
      setSingleWorking(null);
    }
  }

  const filters: Array<{ key: FilterKey; label: string }> = [
    { key: "all", label: "All" },
    { key: "not_researched", label: "Not researched" },
    { key: "completed", label: "Completed" },
    { key: "needs_review", label: "Needs review" },
    { key: "in_progress", label: "In progress" },
    { key: "failed", label: "Failed" },
  ];

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-2xl border border-sage-200/80 bg-gradient-to-br from-white via-white to-emerald-50/40 p-4 shadow-card">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-44 w-44 rounded-full bg-emerald-400/10 blur-3xl" />
        <div className="relative flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-[0_8px_18px_-8px_rgba(17,184,156,0.9)] ring-1 ring-inset ring-white/20">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-navy-950">How research stays grounded</p>
              <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-sage-600">
                PartnerPulse fetches the prospect’s website (and, when enabled, OpenAI web search with citations). Every claim is tied
                to a verifiable source URL. If there is not enough evidence, the record is marked <strong>Needs review</strong> and
                email generation is blocked — nothing is invented to fill the gap.
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                <Badge variant={provider === "openai" ? "info" : "purple"}>
                  Provider: {provider === "openai" ? "OpenAI" : "Mock demo extractor"}
                </Badge>
                {provider === "openai" && !openAiConfigured ? (
                  <Badge variant="danger">OPENAI_API_KEY is not configured — research will fail until it is set</Badge>
                ) : null}
                {provider === "mock" ? (
                  <Badge variant="outline">AI_PROVIDER=mock — deterministic demo output, no generative API calls</Badge>
                ) : null}
                <Badge variant="outline">Up to {MAX_BULK_RESEARCH} prospects per batch</Badge>
              </div>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => router.refresh()}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {filters.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                filter === item.key
                  ? "bg-gradient-to-r from-emerald-600 to-emerald-500 text-white shadow-[0_6px_16px_-8px_rgba(17,184,156,0.85)]"
                  : "bg-white text-sage-600 ring-1 ring-sage-200 hover:bg-sage-50"
              }`}
            >
              {item.label}
              <span className={`rounded-full px-1.5 text-[10px] ${filter === item.key ? "bg-white/15 text-white" : "bg-sage-100 text-sage-500"}`}>
                {counts[item.key]}
              </span>
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sage-400" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search prospects…"
            className="h-9 pl-8 text-sm"
            aria-label="Search prospects for research"
          />
        </div>
      </div>

      {selectedEligible.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/90 via-emerald-50/50 to-white px-4 py-2.5 shadow-sm">
          <p className="text-sm text-emerald-900">
            <span className="font-semibold">{selectedEligible.length}</span> selected
            {overLimit ? ` — limit is ${MAX_BULK_RESEARCH} per batch` : ""}
            <span className="ml-2 text-xs text-emerald-700">Queued research runs in the background worker.</span>
          </p>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())} disabled={batchWorking}>
              Clear
            </Button>
            <Button size="sm" onClick={runBatch} loading={batchWorking} disabled={overLimit}>
              <Sparkles className="mr-1.5 h-3.5 w-3.5" /> Research selected
            </Button>
          </div>
        </div>
      ) : null}

      {visible.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-sage-300/80 bg-white/70 px-6 py-14 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
          <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-50 to-emerald-100/70 text-emerald-700 ring-1 ring-emerald-200/60">
            <Sparkles className="h-5 w-5" />
          </span>
          <p className="text-[15px] font-semibold tracking-[-0.015em] text-navy-950">No prospects in this view</p>
          <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-sage-500">
            {prospects.length === 0
              ? "Import prospects or add them manually first, then run research here."
              : "Try another filter or clear your search."}
          </p>
          {prospects.length === 0 ? (
            <Button asChild size="sm" className="mt-3">
              <Link href="/import">Import data</Link>
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-sage-200/80 bg-white shadow-card">
          <div className="flex items-center justify-between border-b border-sage-100 bg-gradient-to-r from-sage-50/80 via-white to-sage-50/60 px-4 py-2.5">
            <label className="flex items-center gap-2 text-xs font-medium text-sage-600">
              <Checkbox
                checked={allSelected}
                onChange={toggleAll}
                disabled={eligibleVisible.length === 0}
                aria-label="Select all visible eligible prospects"
              />
              Select all shown ({eligibleVisible.length} eligible)
            </label>
            <span className="hidden text-[11px] text-sage-400 sm:block">Unsubscribed, bounced and archived prospects are excluded from research</span>
          </div>
          <ul className="divide-y divide-sage-100">
            {visible.map((row) => {
              const research = row.latestResearch;
              const blocked = BLOCKED.has(row.status);
              const isSelected = selected.has(row.id);
              return (
                <li key={row.id} className={`flex flex-col gap-3 px-4 py-3.5 transition sm:flex-row sm:items-start ${isSelected ? "bg-emerald-50/50 shadow-[inset_2px_0_0_rgb(20,184,166)]" : "hover:bg-sage-50/60"}`}>
                  <div className="flex items-start gap-3 sm:w-64 sm:shrink-0">
                    <Checkbox
                      checked={isSelected}
                      disabled={blocked}
                      onChange={() => toggle(row.id)}
                      aria-label={`Select ${row.companyName}`}
                      className="mt-0.5"
                    />
                    <div className="min-w-0">
                      <Link href={`/prospects/${row.id}`} className="group block">
                        <p className="truncate text-sm font-semibold text-navy-950 group-hover:text-emerald-700 group-hover:underline">
                          {row.companyName}
                        </p>
                      </Link>
                      <p className="mt-0.5 truncate text-xs text-sage-500">
                        {[row.industry, row.country].filter(Boolean).join(" · ") || "No industry or country"}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <ProspectStatusBadge status={row.status} />
                        <PriorityBadge priority={row.priority} />
                      </div>
                    </div>
                  </div>

                  <div className="min-w-0 flex-1 sm:border-l sm:border-sage-100 sm:pl-4">
                    {!research ? (
                      <div className="flex flex-wrap items-center gap-2 text-xs text-sage-500">
                        <Clock className="h-3.5 w-3.5 text-sage-400" />
                        Not researched yet.
                        {row.website ? (
                          <span className="inline-flex items-center gap-1 text-sage-500">
                            <Globe className="h-3 w-3" /> {hostOf(row.website)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-700">
                            <TriangleAlert className="h-3 w-3" /> No website — add one or notes for usable evidence
                          </span>
                        )}
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center gap-2">
                          <ResearchStatusBadge status={research.status} />
                          {research.status === "COMPLETED" || research.status === "NEEDS_REVIEW" ? (
                            <span className="text-xs text-sage-500">{research.confidence}% confidence</span>
                          ) : null}
                          <span className="text-[11px] text-sage-400">
                            {research.status === "IN_PROGRESS" ? "Started" : "Updated"} {formatRelative(research.completedAt || research.createdAt)}
                          </span>
                          {research.provider ? (
                            <span className="text-[11px] text-sage-400">· {research.provider === "mock" ? "Mock demo" : research.provider}</span>
                          ) : null}
                        </div>
                        {research.status === "COMPLETED" ? (
                          <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-sage-600">
                            {research.reasoning || "Research completed with verifiable evidence."}
                          </p>
                        ) : null}
                        {research.status === "NEEDS_REVIEW" ? (
                          <p className="mt-1.5 text-[13px] leading-relaxed text-amber-800">
                            Needs manual review before automatic personalisation.
                            {research.reasoning ? ` ${research.reasoning}` : ""}
                          </p>
                        ) : null}
                        {research.status === "FAILED" ? (
                          <p className="mt-1.5 text-[13px] leading-relaxed text-rose-700">
                            {research.error || "The last research attempt failed. Try again."}
                          </p>
                        ) : null}
                        {research.status === "IN_PROGRESS" || research.status === "PENDING" ? (
                          <p className="mt-1.5 text-[13px] text-sky-700">Research is running. Refresh in a moment to see the result.</p>
                        ) : null}
                      </>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 sm:justify-end">
                    {!blocked ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => runSingle(row)}
                        loading={singleWorking === row.id}
                        disabled={singleWorking !== null || batchWorking}
                      >
                        <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                        {research ? "Rerun" : "Research"}
                      </Button>
                    ) : null}
                    <Button asChild variant="ghost" size="sm">
                      <Link href={`/prospects/${row.id}`} aria-label={`Open ${row.companyName}`}>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
          {pollUntil ? (
            <div className="flex items-center gap-2 border-t border-emerald-100 bg-emerald-50/60 px-4 py-2 text-[11px] text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" /> Auto-refreshing while queued research finishes…
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
