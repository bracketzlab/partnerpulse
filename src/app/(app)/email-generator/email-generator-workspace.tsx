"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Filter,
  Info,
  PenLine,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Wand2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DraftStatusBadge, PriorityBadge, ProspectStatusBadge } from "@/components/status-badges";
import { EMAIL_STYLES, emailStyleLabel, MAX_BULK_DRAFT_GENERATION } from "@/lib/constants";
import { apiFetch, errorMessage, patchJson, postJson } from "@/lib/client-api";
import { formatDateTime, formatRelative } from "@/lib/format";

export interface GeneratorDraft {
  id: string;
  prospectId: string;
  companyName: string;
  contactName: string | null;
  email: string | null;
  website: string | null;
  industry: string | null;
  country: string | null;
  priority: string;
  prospectStatus: string;
  subject: string;
  body: string;
  style: string;
  status: string;
  confidenceScore: number;
  reasoning: string | null;
  evidenceUsed: Array<{ claim: string; sourceUrl?: string | null }>;
  warnings: string[];
  version: number;
  createdAt: string;
  approvedAt: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  model: string | null;
  provider: string | null;
  research: {
    status: string;
    confidence: number;
    reasoning: string | null;
    missingInformation: string[];
    evidenceCount: number;
    createdAt: string;
  } | null;
}

export interface GeneratorProspect {
  id: string;
  companyName: string;
  contactName: string | null;
  email: string | null;
  industry: string | null;
  country: string | null;
  priority: string;
  status: string;
  researchConfidence: number;
  researchCompletedAt: string | null;
  latestDraft: {
    id: string;
    status: string;
    version: number;
    style: string;
    isCurrent: boolean;
    subject: string;
  } | null;
}

type StatusFilter = "ALL" | "DRAFT" | "APPROVED" | "REJECTED";

const FILTERS: Array<{ key: StatusFilter; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "DRAFT", label: "Needs review" },
  { key: "APPROVED", label: "Approved" },
  { key: "REJECTED", label: "Rejected" },
];

function confidenceTone(score: number) {
  if (score >= 75) return "text-emerald-700 bg-emerald-50 ring-emerald-200";
  if (score >= 55) return "text-amber-800 bg-amber-50 ring-amber-200";
  return "text-rose-700 bg-rose-50 ring-rose-200";
}

export function EmailGeneratorWorkspace({
  drafts,
  counts,
  eligibleProspects,
  initialDraftId,
  statusFilter: initialStatusFilter,
  defaultStyle,
  aiProvider,
}: {
  drafts: GeneratorDraft[];
  counts: Record<StatusFilter, number>;
  eligibleProspects: GeneratorProspect[];
  initialDraftId: string | null;
  statusFilter: StatusFilter;
  defaultStyle: string;
  aiProvider: "openai" | "mock";
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"review" | "generate">("review");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(initialStatusFilter);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialDraftId && drafts.some((draft) => draft.id === initialDraftId)
      ? initialDraftId
      : drafts[0]?.id ?? null,
  );
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [working, setWorking] = useState<string | null>(null);
  const [rejectDialog, setRejectDialog] = useState<{ ids: string[]; bulk: boolean } | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [regenerateOpen, setRegenerateOpen] = useState(false);
  const [regenerateStyle, setRegenerateStyle] = useState(defaultStyle);

  // Generate tab state
  const [genStyle, setGenStyle] = useState(defaultStyle);
  const [genSearch, setGenSearch] = useState("");
  const [genSelected, setGenSelected] = useState<Set<string>>(new Set());
  const [pollUntil, setPollUntil] = useState<number | null>(null);

  const filteredDrafts = useMemo(
    () => (statusFilter === "ALL" ? drafts : drafts.filter((draft) => draft.status === statusFilter)),
    [drafts, statusFilter],
  );

  const selected = drafts.find((draft) => draft.id === selectedId) ?? null;

  // Keep the selected draft valid as data refreshes or filters change.
  useEffect(() => {
    if (selectedId && drafts.some((draft) => draft.id === selectedId)) {
      if (filteredDrafts.some((draft) => draft.id === selectedId)) return;
      if (filteredDrafts.length > 0) setSelectedId(filteredDrafts[0].id);
      return;
    }
    if (!selectedId || !drafts.some((draft) => draft.id === selectedId)) {
      if (filteredDrafts.length > 0) setSelectedId(filteredDrafts[0].id);
      else if (!selectedId) setSelectedId(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drafts, statusFilter]);

  useEffect(() => {
    setSelectedIds((previous) => {
      const valid = new Set(drafts.map((draft) => draft.id));
      const next = new Set(Array.from(previous).filter((id) => valid.has(id)));
      return next.size === previous.size ? previous : next;
    });
  }, [drafts]);

  useEffect(() => {
    if (!selected) return;
    setSubject(selected.subject);
    setBody(selected.body);
    // Reset editor only when the saved content or selected draft changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id, selected?.subject, selected?.body]);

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

  const dirty = Boolean(selected && (subject.trim() !== selected.subject || body.trim() !== selected.body));
  const busy = working !== null;

  function applyStatusFilter(next: StatusFilter) {
    setStatusFilter(next);
    const nextList = next === "ALL" ? drafts : drafts.filter((draft) => draft.status === next);
    setSelectedId(nextList[0]?.id ?? null);
    setSelectedIds(new Set());
  }

  function toggleBulk(id: string) {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function saveDraft(): Promise<boolean> {
    if (!selected) return false;
    if (!subject.trim() || !body.trim()) {
      toast.error("Subject and email body cannot be empty.");
      return false;
    }
    if (!dirty) return true;
    setWorking("save");
    try {
      await patchJson(`/api/drafts/${selected.id}`, { subject: subject.trim(), body: body.trim() });
      toast.success("Draft changes saved");
      if (selected.status === "APPROVED") toast.info("Editing an approved email reopens it for review.");
      router.refresh();
      return true;
    } catch (error) {
      toast.error(errorMessage(error, "Could not save the draft."));
      return false;
    } finally {
      setWorking(null);
    }
  }

  async function approveSelected(draft: GeneratorDraft) {
    if (!subject.trim() || !body.trim()) {
      toast.error("Subject and email body cannot be empty.");
      return;
    }
    setWorking("approve");
    try {
      if (draft.id === selectedId && dirty) {
        await patchJson(`/api/drafts/${draft.id}`, { subject: subject.trim(), body: body.trim() });
      }
      await postJson(`/api/drafts/${draft.id}/approve`);
      toast.success(`Approved email for ${draft.companyName}. It is now available for campaigns.`);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, "Could not approve this email."));
      router.refresh();
    } finally {
      setWorking(null);
    }
  }

  async function submitReject() {
    if (!rejectDialog) return;
    setWorking("reject");
    try {
      if (rejectDialog.bulk) {
        const result = await postJson<{ rejectedCount: number; skipped: Array<{ id: string; reason: string }> }>(
          "/api/drafts/bulk-reject",
          { draftIds: rejectDialog.ids, reason: rejectReason.trim() || null },
        );
        toast.success(
          `Rejected ${result.rejectedCount} email${result.rejectedCount === 1 ? "" : "s"}.` +
            (result.skipped.length ? ` ${result.skipped.length} could not be rejected.` : ""),
        );
        setSelectedIds(new Set());
      } else {
        await postJson(`/api/drafts/${rejectDialog.ids[0]}/reject`, { reason: rejectReason.trim() || null });
        toast.success("Email draft rejected.");
      }
      setRejectDialog(null);
      setRejectReason("");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, "Could not reject the email."));
    } finally {
      setWorking(null);
    }
  }

  async function approveBulk() {
    const ids = Array.from(selectedIds);
    if (!ids.length) return;
    setWorking("bulk");
    try {
      const result = await postJson<{ approvedCount: number; skipped: Array<{ id: string; reason: string }> }>(
        "/api/drafts/bulk-approve",
        { draftIds: ids },
      );
      if (result.approvedCount > 0) {
        toast.success(`Approved ${result.approvedCount} email${result.approvedCount === 1 ? "" : "s"}.`);
      }
      if (result.skipped.length > 0) {
        toast.warning(`${result.skipped.length} email${result.skipped.length === 1 ? "" : "s"} could not be approved: ${result.skipped[0].reason}`);
      }
      setSelectedIds(new Set());
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, "Could not approve the selected emails."));
    } finally {
      setWorking(null);
    }
  }

  async function regenerate() {
    if (!selected) return;
    setWorking("regenerate");
    try {
      const result = await postJson<{ draft: { draftId: string; version: number }; cancelledQueuedRecipients: number }>(
        `/api/drafts/${selected.id}/regenerate`,
        { style: regenerateStyle },
      );
      toast.success(`New draft v${result.draft.version} generated for ${selected.companyName}.`);
      if (result.cancelledQueuedRecipients > 0) {
        toast.info(`${result.cancelledQueuedRecipients} queued campaign email${result.cancelledQueuedRecipients === 1 ? " was" : "s were"} cancelled until the new version is approved.`);
      }
      setRegenerateOpen(false);
      applyStatusFilter("ALL");
      setSelectedId(result.draft.draftId);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, "Could not regenerate this draft."));
    } finally {
      setWorking(null);
    }
  }

  const filteredProspects = useMemo(() => {
    const q = genSearch.trim().toLowerCase();
    if (!q) return eligibleProspects;
    return eligibleProspects.filter((prospect) =>
      [prospect.companyName, prospect.contactName, prospect.email, prospect.industry, prospect.country]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q)),
    );
  }, [eligibleProspects, genSearch]);

  const genEligibleVisible = filteredProspects;
  const genAllSelected = genEligibleVisible.length > 0 && genEligibleVisible.every((p) => genSelected.has(p.id));

  function toggleGenSelected(id: string) {
    setGenSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleGenAll() {
    setGenSelected((previous) => {
      if (genAllSelected) {
        const next = new Set(previous);
        for (const p of genEligibleVisible) next.delete(p.id);
        return next;
      }
      const next = new Set(previous);
      for (const p of genEligibleVisible.slice(0, MAX_BULK_DRAFT_GENERATION)) next.add(p.id);
      return next;
    });
  }

  async function generateDrafts() {
    const ids = Array.from(genSelected);
    if (!ids.length) {
      toast.error("Select at least one researched prospect.");
      return;
    }
    if (ids.length > MAX_BULK_DRAFT_GENERATION) {
      toast.error(`Select up to ${MAX_BULK_DRAFT_GENERATION} prospects at a time.`);
      return;
    }
    setWorking("generate");
    try {
      const result = await apiFetch<{
        mode: "sync" | "queued";
        draft?: { draftId: string; version: number };
        queued?: number;
      }>("/api/drafts/generate", {
        method: "POST",
        body: JSON.stringify({ prospectIds: ids, style: genStyle }),
      });
      setGenSelected(new Set());
      if (result.mode === "sync" && result.draft) {
        toast.success("Draft generated. Review the evidence and confidence before approving.");
        setTab("review");
        applyStatusFilter("ALL");
        setSelectedId(result.draft.draftId);
        router.refresh();
      } else {
        toast.success(`${result.queued ?? ids.length} email draft${(result.queued ?? ids.length) === 1 ? "" : "s"} queued. They will appear for review as the worker finishes.`);
        setPollUntil(Date.now() + 25_000);
        router.refresh();
      }
    } catch (error) {
      toast.error(errorMessage(error, "Could not generate drafts."));
    } finally {
      setWorking(null);
    }
  }

  const selectedArray = Array.from(selectedIds);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-2xl border border-sage-200/80 bg-white/90 p-1 shadow-card backdrop-blur">
          <button
            type="button"
            onClick={() => setTab("review")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
              tab === "review" ? "bg-gradient-to-r from-emerald-600 to-emerald-500 text-white shadow-[0_6px_16px_-8px_rgba(17,184,156,0.85)]" : "text-sage-600 hover:bg-sage-50"
            }`}
          >
            <FileText className="h-4 w-4" /> Review & approve
            {counts.DRAFT > 0 ? (
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${tab === "review" ? "bg-white/15 text-white" : "bg-amber-100 text-amber-800"}`}>
                {counts.DRAFT}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            onClick={() => setTab("generate")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
              tab === "generate" ? "bg-gradient-to-r from-emerald-600 to-emerald-500 text-white shadow-[0_6px_16px_-8px_rgba(17,184,156,0.85)]" : "text-sage-600 hover:bg-sage-50"
            }`}
          >
            <Wand2 className="h-4 w-4" /> Generate new emails
          </button>
        </div>
        <div className="flex items-center gap-2 text-xs text-sage-500">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          Every email needs your approval before it can enter a campaign.
          <Button variant="ghost" size="sm" className="h-8" onClick={() => router.refresh()}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh
          </Button>
        </div>
      </div>

      {pollUntil ? (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/90 via-emerald-50/50 to-white px-4 py-2.5 text-xs text-emerald-900 shadow-sm">
          <Clock className="h-3.5 w-3.5" /> Background generation is running — this page refreshes automatically as drafts arrive.
        </div>
      ) : null}

      {tab === "review" ? (
        <div className="grid gap-5 xl:grid-cols-[330px_minmax(0,1fr)]">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {FILTERS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => applyStatusFilter(item.key)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                    statusFilter === item.key
                      ? "bg-gradient-to-r from-emerald-600 to-emerald-500 text-white shadow-[0_6px_16px_-8px_rgba(17,184,156,0.85)]"
                      : "bg-white text-sage-600 ring-1 ring-sage-200 hover:bg-sage-50"
                  }`}
                >
                  {item.label}
                  <span className={`rounded-full px-1.5 text-[10px] ${statusFilter === item.key ? "bg-white/15 text-white" : "bg-sage-100 text-sage-500"}`}>
                    {counts[item.key]}
                  </span>
                </button>
              ))}
            </div>

            {selectedIds.size > 0 ? (
              <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/90 via-emerald-50/50 to-white p-3.5 shadow-sm">
                <p className="text-xs font-semibold text-emerald-900">{selectedIds.size} selected</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button size="sm" className="h-8" onClick={approveBulk} loading={working === "bulk"} disabled={busy}>
                    <ThumbsUp className="mr-1.5 h-3.5 w-3.5" /> Approve selected
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8"
                    onClick={() => {
                      setRejectReason("");
                      setRejectDialog({ ids: selectedArray, bulk: true });
                    }}
                    disabled={busy}
                  >
                    <ThumbsDown className="mr-1.5 h-3.5 w-3.5" /> Reject
                  </Button>
                  <Button size="sm" variant="ghost" className="h-8" onClick={() => setSelectedIds(new Set())} disabled={busy}>
                    Clear
                  </Button>
                </div>
                <p className="mt-1.5 text-[11px] leading-snug text-emerald-800">
                  Bulk approve uses each draft’s saved content. Save edits on a draft before selecting it for bulk approval.
                </p>
              </div>
            ) : null}

            <div className="overflow-hidden rounded-2xl border border-sage-200/80 bg-white shadow-card">
              {filteredDrafts.length === 0 ? (
                <div className="px-5 py-10 text-center">
                  <span className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-50 to-emerald-100/70 text-emerald-700 ring-1 ring-emerald-200/60">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <p className="text-sm font-semibold text-navy-950">
                    {drafts.length === 0 ? "No email drafts yet" : "Nothing in this status"}
                  </p>
                  <p className="mx-auto mt-1 max-w-[240px] text-xs leading-relaxed text-sage-500">
                    {drafts.length === 0
                      ? "Research prospects first, then generate emails in the tone you want."
                      : "Try another filter to see other drafts."}
                  </p>
                  {drafts.length === 0 ? (
                    <Button size="sm" className="mt-3" onClick={() => setTab("generate")}>
                      Generate emails
                    </Button>
                  ) : null}
                </div>
              ) : (
                <ul className="max-h-[70vh] divide-y divide-sage-100 overflow-y-auto scrollbar-thin">
                  {filteredDrafts.map((draft) => {
                    const active = draft.id === selectedId;
                    const checked = selectedIds.has(draft.id);
                    return (
                      <li key={draft.id} className={`flex items-start gap-2.5 px-3 py-3 transition ${active ? "bg-gradient-to-r from-emerald-50/80 via-emerald-50/40 to-white shadow-[inset_2px_0_0_rgb(20,184,166)]" : "hover:bg-sage-50/60"}`}>
                        <Checkbox
                          checked={checked}
                          onChange={() => toggleBulk(draft.id)}
                          aria-label={`Select draft for ${draft.companyName}`}
                          className="mt-1"
                        />
                        <button type="button" onClick={() => setSelectedId(draft.id)} className="min-w-0 flex-1 text-left">
                          <div className="flex items-start justify-between gap-2">
                            <p className={`truncate text-sm font-semibold ${active ? "text-emerald-900" : "text-navy-950"}`}>
                              {draft.companyName}
                            </p>
                            <DraftStatusBadge status={draft.status} />
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-sage-600">{draft.subject}</p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-sage-400">
                            <span className="font-medium text-sage-500">v{draft.version}</span>
                            <span>{emailStyleLabel(draft.style)}</span>
                            <span className={`rounded px-1.5 py-0.5 font-medium ${confidenceTone(draft.confidenceScore)}`}>
                              {draft.confidenceScore}%
                            </span>
                            <span>{formatRelative(draft.createdAt)}</span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <p className="flex items-start gap-1.5 px-1 text-[11px] leading-relaxed text-sage-400">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Old draft versions stay in the prospect’s history. Only the current version is shown here.
            </p>
          </div>

          <div className="min-w-0">
            {!selected ? (
              <div className="flex flex-col items-center rounded-2xl border border-dashed border-sage-300/80 bg-white/70 px-6 py-16 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-sage-50 text-sage-400 ring-1 ring-sage-200/70"><FileText className="h-5 w-5" /></span>
                <p className="text-sm font-semibold text-navy-950">
                  {selectedId && drafts.some((draft) => draft.id === selectedId) === false ? "Loading the new draft…" : "Select a draft to review"}
                </p>
                <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-sage-500">
                  The review pane shows the email, evidence, reasoning, confidence and warnings side by side.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="relative overflow-hidden rounded-2xl border border-sage-200/80 bg-gradient-to-br from-white via-white to-emerald-50/35 p-5 shadow-card">
                  <div aria-hidden className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-emerald-500 via-emerald-400 to-transparent" />
                  <div className="relative flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/prospects/${selected.prospectId}`}
                          className="text-lg font-semibold tracking-tight text-navy-950 hover:text-emerald-700 hover:underline"
                        >
                          {selected.companyName}
                        </Link>
                        <ProspectStatusBadge status={selected.prospectStatus} />
                        <PriorityBadge priority={selected.priority} />
                      </div>
                      <p className="mt-1 text-sm text-sage-600">
                        <span className="font-medium text-navy-900">Recipient:</span>{" "}
                        {selected.contactName ? `${selected.contactName} · ` : "No verified contact name (greets team) · "}
                        {selected.email ? (
                          <span className="font-medium text-navy-900">{selected.email}</span>
                        ) : (
                          <span className="font-semibold text-rose-700">No recipient email on file</span>
                        )}
                      </p>
                      <p className="mt-0.5 text-[11px] text-sage-400">
                        Draft v{selected.version} · {emailStyleLabel(selected.style)} · Generated {formatDateTime(selected.createdAt)}
                        {selected.model ? ` · ${selected.provider === "mock" ? "mock demo" : selected.provider || "AI"} / ${selected.model}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <DraftStatusBadge status={selected.status} />
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${confidenceTone(selected.confidenceScore)}`}>
                        {selected.confidenceScore}% confidence
                      </span>
                    </div>
                  </div>

                  {selected.status === "APPROVED" ? (
                    <div className="relative mt-4 flex items-start gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5 text-[13px] text-emerald-900">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                      <span>
                        Approved{selected.approvedAt ? ` ${formatDateTime(selected.approvedAt)}` : ""} and available for campaigns.
                        Editing the subject or body reopens it for review and cancels any queued campaign emails using this draft.
                      </span>
                    </div>
                  ) : null}
                  {selected.status === "REJECTED" ? (
                    <div className="mt-4 rounded-xl border border-rose-200/80 bg-rose-50/70 px-3.5 py-2.5 text-[13px] text-rose-800">
                      Rejected{selected.rejectedAt ? ` ${formatDateTime(selected.rejectedAt)}` : ""}.
                      {selected.rejectionReason ? ` Reason: ${selected.rejectionReason}` : ""} Edit it to revise, or regenerate a fresh draft.
                    </div>
                  ) : null}
                  {!selected.email ? (
                    <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/80 px-3.5 py-2.5 text-[13px] text-amber-900">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      Add a valid recipient email on the prospect before approving this email.
                    </div>
                  ) : null}
                  {selected.confidenceScore < 60 ? (
                    <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/80 px-3.5 py-2.5 text-[13px] text-amber-900">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      Low confidence score — review the evidence and wording carefully before approving.
                    </div>
                  ) : null}
                </div>

                <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)]">
                  <div className="overflow-hidden rounded-2xl border border-sage-200/80 bg-white p-5 shadow-card">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 text-sm font-semibold text-navy-950">
                        <PenLine className="h-4 w-4 text-emerald-700" /> Email content
                      </h3>
                      {dirty ? (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">Unsaved changes</span>
                      ) : (
                        <span className="text-[11px] text-sage-400">Plain text · saved edits stay pending review</span>
                      )}
                    </div>
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="draft-subject">Subject</Label>
                          <span className="text-[11px] text-sage-400">{subject.length}/200</span>
                        </div>
                        <Input
                          id="draft-subject"
                          value={subject}
                          maxLength={200}
                          onChange={(event) => setSubject(event.target.value)}
                          placeholder="Subject line"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="draft-body">Body</Label>
                          <span className="text-[11px] text-sage-400">{body.length.toLocaleString()} characters</span>
                        </div>
                        <Textarea
                          id="draft-body"
                          value={body}
                          onChange={(event) => setBody(event.target.value)}
                          rows={18}
                          className="min-h-[360px] font-sans text-[13.5px] leading-relaxed"
                        />
                      </div>
                      <p className="rounded-xl border border-sage-200/60 bg-gradient-to-r from-sage-50/90 via-white to-sage-50/60 px-3.5 py-2.5 text-[11px] leading-relaxed text-sage-500">
                        Do not add unsubscribe text or an address here — PartnerPulse appends the compliance footer (sender
                        company, registered postal address, support email and one-click unsubscribe link) automatically when the
                        email is sent.
                      </p>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-sage-100 pt-4">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={saveDraft}
                        loading={working === "save"}
                        disabled={!dirty || busy}
                      >
                        Save draft
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => approveSelected(selected)}
                        loading={working === "approve"}
                        disabled={selected.status === "APPROVED" || busy}
                      >
                        <Check className="mr-1.5 h-4 w-4" />
                        {selected.status === "APPROVED" ? "Approved" : dirty ? "Save & approve" : "Approve email"}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setRegenerateStyle(selected.style);
                          setRegenerateOpen(true);
                        }}
                        disabled={busy}
                      >
                        <Wand2 className="mr-1.5 h-3.5 w-3.5" /> Regenerate
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                        onClick={() => {
                          setRejectReason("");
                          setRejectDialog({ ids: [selected.id], bulk: false });
                        }}
                        disabled={busy || selected.status === "REJECTED"}
                      >
                        <ThumbsDown className="mr-1.5 h-3.5 w-3.5" /> Reject
                      </Button>
                    </div>
                    {dirty ? (
                      <p className="mt-2 text-[11px] text-amber-700">
                        “Save &amp; approve” saves your edits first, then approves the updated version. Approving marks it READY for
                        campaigns — it does not send anything.
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-4">
                    <div className="rounded-2xl border border-sage-200/80 bg-white p-4 shadow-card">
                      <h3 className="flex items-center gap-2 text-sm font-semibold text-navy-950">
                        <Sparkles className="h-4 w-4 text-emerald-700" /> Why this draft
                      </h3>
                      <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-sage-600">
                        {selected.reasoning || "No reasoning was recorded for this draft."}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-sage-200/80 bg-white p-4 shadow-card">
                      <div className="flex items-center justify-between">
                        <h3 className="flex items-center gap-2 text-sm font-semibold text-navy-950">
                          <ShieldCheck className="h-4 w-4 text-emerald-700" /> Evidence used
                        </h3>
                        <span className="text-[11px] text-sage-400">{selected.evidenceUsed.length} item{selected.evidenceUsed.length === 1 ? "" : "s"}</span>
                      </div>
                      {selected.evidenceUsed.length === 0 ? (
                        <p className="mt-2 text-[13px] text-sage-500">No evidence references were recorded. Review carefully before approving.</p>
                      ) : (
                        <ul className="mt-2 space-y-2">
                          {selected.evidenceUsed.map((item, index) => (
                            <li key={index} className="rounded-xl border border-sage-200/60 bg-gradient-to-b from-sage-50/90 to-white p-2.5 text-[12.5px] leading-relaxed text-navy-900">
                              {item.claim}
                              {item.sourceUrl ? (
                                <a
                                  href={item.sourceUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="mt-1 flex items-center gap-1 break-all text-[11px] text-emerald-700 hover:underline"
                                >
                                  <ExternalLink className="h-3 w-3 shrink-0" /> {item.sourceUrl}
                                </a>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      )}
                      {selected.research ? (
                        <p className="mt-2.5 border-t border-sage-100 pt-2 text-[11px] leading-relaxed text-sage-500">
                          Source research: {selected.research.confidence}% confidence, {selected.research.evidenceCount} evidence item
                          {selected.research.evidenceCount === 1 ? "" : "s"}, {formatDateTime(selected.research.createdAt)}.
                        </p>
                      ) : null}
                    </div>

                    {(selected.warnings.length > 0 || (selected.research?.missingInformation.length ?? 0) > 0) ? (
                      <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-4">
                        <h3 className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                          <AlertTriangle className="h-4 w-4 text-amber-600" /> Warnings &amp; gaps
                        </h3>
                        {selected.warnings.length > 0 ? (
                          <ul className="mt-2 list-disc space-y-1 pl-5 text-[12.5px] leading-relaxed text-amber-900">
                            {selected.warnings.map((warning, index) => (
                              <li key={index}>{warning}</li>
                            ))}
                          </ul>
                        ) : null}
                        {selected.research && selected.research.missingInformation.length > 0 ? (
                          <div className="mt-3">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">Missing from research</p>
                            <ul className="mt-1 list-disc space-y-1 pl-5 text-[12.5px] leading-relaxed text-amber-900">
                              {selected.research.missingInformation.map((item, index) => (
                                <li key={index}>{item}</li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-emerald-200/60 bg-gradient-to-br from-emerald-50/80 to-white p-4 text-[12.5px] leading-relaxed text-emerald-900">
                        <CheckCircle2 className="mb-1 h-4 w-4 text-emerald-700" />
                        No missing-information warnings were raised for this draft. Still confirm the tone and facts read correctly.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {tab === "generate" ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
          <div className="space-y-4">
            <div className="rounded-2xl border border-sage-200/80 bg-white p-4 shadow-card">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-navy-950">
                <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100"><PenLine className="h-3.5 w-3.5" /></span> 1. Choose a tone
              </h3>
              <div className="mt-3 space-y-2">
                {EMAIL_STYLES.map((style) => {
                  const active = genStyle === style.value;
                  return (
                    <button
                      key={style.value}
                      type="button"
                      onClick={() => setGenStyle(style.value)}
                      className={`w-full rounded-xl border p-3.5 text-left transition ${
                        active
                          ? "border-emerald-400 bg-gradient-to-br from-emerald-50/90 to-white shadow-sm ring-2 ring-emerald-500/15"
                          : "border-sage-200/80 bg-white hover:border-emerald-200 hover:bg-sage-50/60"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-navy-950">{style.label}</span>
                        {active ? <Check className="h-4 w-4 shrink-0 text-emerald-700" /> : null}
                      </div>
                      <p className="mt-1 text-[12px] leading-relaxed text-sage-600">{style.description}</p>
                      <p className="mt-1.5 text-[11px] text-sage-400">Best for: {style.bestFor}</p>
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 rounded-xl border border-sage-200/60 bg-sage-50/70 px-3.5 py-2.5 text-[11px] leading-relaxed text-sage-500">
                AI provider: <strong>{aiProvider === "mock" ? "Mock demo extractor (AI_PROVIDER=mock)" : "OpenAI"}</strong>. Drafts are
                built only from completed research with evidence; if research needs review, generation is blocked.
              </p>
            </div>
            <Button
              className="w-full"
              onClick={generateDrafts}
              loading={working === "generate"}
              disabled={genSelected.size === 0 || busy}
            >
              <Sparkles className="mr-1.5 h-4 w-4" />
              Generate {genSelected.size > 0 ? `${genSelected.size} draft${genSelected.size === 1 ? "" : "s"}` : "drafts"}
            </Button>
            <p className="px-1 text-[11px] leading-relaxed text-sage-500">
              A single prospect generates immediately. Multiple prospects are queued for the background worker
              {` (up to ${MAX_BULK_DRAFT_GENERATION} at a time)`}. Generating a new draft supersedes older versions and cancels any
              queued campaign emails waiting on a previously approved version.
            </p>
          </div>

          <div className="rounded-2xl border border-sage-200/80 bg-white shadow-card">
            <div className="flex flex-col gap-3 border-b border-sage-100 bg-gradient-to-r from-white via-white to-emerald-50/25 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-navy-950">2. Select researched prospects</h3>
                <p className="text-xs text-sage-500">
                  {eligibleProspects.length} prospect{eligibleProspects.length === 1 ? "" : "s"} have completed research and are ready for drafting.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-2 rounded-xl border border-sage-200/80 bg-white px-2.5 py-1.5 text-xs text-sage-600 shadow-sm">
                  <Checkbox
                    checked={genAllSelected}
                    onChange={toggleGenAll}
                    disabled={genEligibleVisible.length === 0}
                    aria-label="Select all visible prospects"
                  />
                  Select shown
                </label>
              </div>
            </div>

            {eligibleProspects.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <Sparkles className="mx-auto mb-3 h-6 w-6 text-sage-400" />
                <p className="text-sm font-semibold text-navy-950">No researched prospects ready for drafting</p>
                <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-sage-500">
                  Run AI research until a prospect has a completed, evidence-backed research brief. Records that need manual review
                  cannot be turned into emails.
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  <Button asChild size="sm">
                    <Link href="/ai-research">Go to AI Research</Link>
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <div className="border-b border-sage-100 p-3">
                  <div className="relative">
                    <Filter className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sage-400" />
                    <Input
                      value={genSearch}
                      onChange={(event) => setGenSearch(event.target.value)}
                      placeholder="Filter researched prospects…"
                      className="h-9 pl-8 text-sm"
                      aria-label="Filter researched prospects"
                    />
                  </div>
                </div>
                {genEligibleVisible.length === 0 ? (
                  <p className="px-4 py-10 text-center text-sm text-sage-500">No prospects match “{genSearch}”.</p>
                ) : (
                  <ul className="max-h-[62vh] divide-y divide-sage-100 overflow-y-auto scrollbar-thin">
                    {genEligibleVisible.map((prospect) => {
                      const checked = genSelected.has(prospect.id);
                      const hasApproved = prospect.latestDraft?.status === "APPROVED" && prospect.latestDraft.isCurrent;
                      return (
                        <li key={prospect.id} className={`flex items-start gap-3 px-4 py-3 transition ${checked ? "bg-emerald-50/60 shadow-[inset_2px_0_0_rgb(20,184,166)]" : "hover:bg-sage-50/60"}`}>
                          <Checkbox
                            checked={checked}
                            onChange={() => toggleGenSelected(prospect.id)}
                            aria-label={`Select ${prospect.companyName} for email generation`}
                            className="mt-1"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link href={`/prospects/${prospect.id}`} className="truncate text-sm font-semibold text-navy-950 hover:text-emerald-700 hover:underline">
                                {prospect.companyName}
                              </Link>
                              <ProspectStatusBadge status={prospect.status} />
                              <PriorityBadge priority={prospect.priority} />
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                                Research {prospect.researchConfidence}%
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-xs text-sage-500">
                              {prospect.contactName || "No verified contact name"} · {prospect.email || <span className="font-medium text-amber-700">No email — approval will be blocked</span>}
                              {prospect.industry || prospect.country ? ` · ${[prospect.industry, prospect.country].filter(Boolean).join(", ")}` : ""}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                              {prospect.latestDraft ? (
                                <span className="inline-flex items-center gap-1 text-sage-500">
                                  <DraftStatusBadge status={prospect.latestDraft.status} />
                                  <span>
                                    v{prospect.latestDraft.version} · {emailStyleLabel(prospect.latestDraft.style)}
                                  </span>
                                </span>
                              ) : (
                                <span className="text-sage-400">No drafts yet</span>
                              )}
                              {hasApproved ? (
                                <span className="text-amber-700">
                                  Has an approved email — generating again supersedes it and cancels queued sends.
                                </span>
                              ) : null}
                            </div>
                          </div>
                          {hasApproved && prospect.latestDraft ? (
                            <Button asChild variant="ghost" size="sm" className="h-8 shrink-0">
                              <Link href={`/email-generator?draft=${prospect.latestDraft.id}`}>Review</Link>
                            </Button>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
                {genEligibleVisible.length > MAX_BULK_DRAFT_GENERATION ? (
                  <p className="border-t border-sage-100 px-4 py-2.5 text-[11px] text-sage-500">
                    “Select shown” selects the first {MAX_BULK_DRAFT_GENERATION} matching prospects so you stay within the batch limit.
                  </p>
                ) : null}
              </>
            )}
          </div>
        </div>
      ) : null}

      <Dialog
        open={Boolean(rejectDialog)}
        onOpenChange={(open) => {
          if (!open) {
            setRejectDialog(null);
            setRejectReason("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {rejectDialog?.bulk ? `Reject ${rejectDialog.ids.length} email${rejectDialog.ids.length === 1 ? "" : "s"}?` : "Reject this email draft?"}
            </DialogTitle>
            <DialogDescription>
              Rejected drafts are not available for campaigns. Any queued campaign emails using {rejectDialog?.bulk ? "these drafts" : "this draft"} will be
              cancelled. You can still edit a rejected draft to revise it or regenerate a new version.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="reject-reason">Reason (optional)</Label>
            <Textarea
              id="reject-reason"
              value={rejectReason}
              onChange={(event) => setRejectReason(event.target.value)}
              rows={3}
              maxLength={500}
              placeholder="e.g. Evidence is too thin, wrong angle, tone off…"
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setRejectDialog(null);
                setRejectReason("");
              }}
              disabled={working === "reject"}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={submitReject} loading={working === "reject"}>
              <ThumbsDown className="mr-1.5 h-4 w-4" /> Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={regenerateOpen} onOpenChange={setRegenerateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Regenerate this email?</DialogTitle>
            <DialogDescription>
              A new draft version will be generated from the latest completed research for {selected?.companyName}. The current
              version stays in history but is no longer current.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="regen-style">Tone for the new version</Label>
            <select
              id="regen-style"
              value={regenerateStyle}
              onChange={(event) => setRegenerateStyle(event.target.value)}
              className="h-9 w-full rounded-xl border border-sage-200 bg-white px-3.5 text-sm text-navy-950 shadow-[inset_0_1px_2px_rgba(10,22,38,0.03)] transition hover:border-sage-300 focus-visible:border-emerald-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/10"
            >
              {EMAIL_STYLES.map((style) => (
                <option key={style.value} value={style.value}>
                  {style.label}
                </option>
              ))}
            </select>
          </div>
          {selected?.status === "APPROVED" ? (
            <p className="flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/80 px-3 py-2.5 text-[12.5px] leading-relaxed text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              Because this draft is approved, regenerating will cancel any queued campaign emails waiting on it. The new version must
              be reviewed and approved before it can be sent.
            </p>
          ) : null}
          {dirty ? (
            <p className="text-xs text-amber-700">Your unsaved edits in the editor will be discarded.</p>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRegenerateOpen(false)} disabled={working === "regenerate"}>
              Cancel
            </Button>
            <Button onClick={regenerate} loading={working === "regenerate"}>
              <Wand2 className="mr-1.5 h-4 w-4" /> Regenerate draft
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Send icon is reserved for the campaign step; kept out of review actions intentionally. */}
      <span className="hidden">
        <Send className="h-3 w-3" />
        <ArrowRight className="h-3 w-3" />
      </span>
    </div>
  );
}
