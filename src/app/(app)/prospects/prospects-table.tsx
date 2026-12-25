"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PriorityBadge, ProspectStatusBadge, ResearchStatusBadge, DraftStatusBadge } from "@/components/status-badges";
import { postJson, errorMessage } from "@/lib/client-api";
import { MAX_BULK_RESEARCH } from "@/lib/constants";
import { formatDate, formatRelative } from "@/lib/format";
import { Pencil } from "lucide-react";
import Link from "next/link";
import { ProspectFormDialog } from "./prospect-form-dialog";

export interface ProspectRow {
  id: string;
  companyName: string;
  contactName: string | null;
  decisionMakerRole: string | null;
  email: string | null;
  website: string | null;
  linkedinUrl: string | null;
  country: string | null;
  industry: string | null;
  companySize: string | null;
  opportunity: string | null;
  businessEvidence: string | null;
  researchSource: string | null;
  priority: string;
  notes: string | null;
  createdByUserId: string | null;
  status: string;
  createdAt: string;
  lastResearchedAt: string | null;
  research: { status: string; confidence: number; needsManualReview: boolean } | null;
  draft: { id: string; status: string; subject: string; version: number; confidenceScore: number } | null;
}

const RESEARCH_BLOCKED = new Set(["UNSUBSCRIBED", "BOUNCED", "ARCHIVED"]);

export function ProspectsTable({
  rows,
  total,
  currentUserId,
}: {
  rows: ProspectRow[];
  total: number;
  currentUserId: string;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [working, setWorking] = useState(false);

  useEffect(() => {
    // Drop selections for rows no longer visible (filters or pagination changed).
    setSelected((previous) => {
      const visible = new Set(rows.map((row) => row.id));
      const next = new Set(Array.from(previous).filter((id) => visible.has(id)));
      return next.size === previous.size ? previous : next;
    });
  }, [rows]);

  const eligibleIds = useMemo(
    () => rows.filter((row) => !RESEARCH_BLOCKED.has(row.status)).map((row) => row.id),
    [rows],
  );
  const allEligibleSelected = eligibleIds.length > 0 && eligibleIds.every((id) => selected.has(id));
  const selectedEligible = eligibleIds.filter((id) => selected.has(id));
  const overLimit = selectedEligible.length > MAX_BULK_RESEARCH;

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
      if (allEligibleSelected) {
        const next = new Set(previous);
        for (const id of eligibleIds) next.delete(id);
        return next;
      }
      const next = new Set(previous);
      for (const id of eligibleIds.slice(0, MAX_BULK_RESEARCH)) next.add(id);
      return next;
    });
  }

  async function researchSelected() {
    if (!selectedEligible.length) return;
    if (overLimit) {
      toast.error(`Select up to ${MAX_BULK_RESEARCH} prospects per research batch.`);
      return;
    }
    setWorking(true);
    try {
      const result = await postJson<{ queued: number; message?: string }>("/api/research/batch", {
        prospectIds: selectedEligible,
      });
      toast.success(
        result.queued > 0
          ? `${result.queued} prospect${result.queued === 1 ? "" : "s"} queued for AI research. The worker is processing them now.`
          : result.message || "No eligible prospects selected.",
      );
      setSelected(new Set());
      router.refresh();
      setTimeout(() => router.refresh(), 4000);
    } catch (error) {
      toast.error(errorMessage(error, "Could not queue research."));
    } finally {
      setWorking(false);
    }
  }

  return (
    <div>
      {selectedEligible.length > 0 ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/90 via-emerald-50/50 to-white px-4 py-2.5 shadow-sm">
          <p className="text-sm text-emerald-900">
            <span className="font-semibold">{selectedEligible.length}</span> selected for research
            {overLimit ? ` (limit ${MAX_BULK_RESEARCH} per batch)` : ""}
          </p>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())} disabled={working}>
              Clear
            </Button>
            <Button size="sm" onClick={researchSelected} loading={working} disabled={overLimit}>
              Run AI research
            </Button>
          </div>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-sage-200/80 bg-white shadow-card">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-9 pr-0">
                <Checkbox
                  checked={allEligibleSelected}
                  onChange={toggleAll}
                  aria-label="Select visible prospects for research"
                  disabled={!eligibleIds.length}
                />
              </TableHead>
              <TableHead>Company</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Research</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Priority</TableHead>
              <TableHead className="text-right">Added</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const blocked = RESEARCH_BLOCKED.has(row.status);
              const isSelected = selected.has(row.id);
              const canEdit = row.createdByUserId === currentUserId;
              return (
                <TableRow key={row.id} className={isSelected ? "bg-emerald-50/40" : undefined}>
                  <TableCell className="pr-0">
                    <Checkbox
                      checked={isSelected}
                      onChange={() => toggle(row.id)}
                      disabled={blocked}
                      aria-label={`Select ${row.companyName}`}
                      title={blocked ? "Unsubscribed, bounced or archived prospects cannot be researched" : undefined}
                    />
                  </TableCell>
                  <TableCell>
                    <Link href={`/prospects/${row.id}`} className="group block min-w-0">
                      <p className="truncate font-medium text-navy-950 group-hover:text-emerald-700 group-hover:underline">
                        {row.companyName}
                      </p>
                      <p className="truncate text-xs text-sage-500">
                        {[row.industry, row.country].filter(Boolean).join(" · ") || "No industry or country yet"}
                      </p>
                    </Link>
                  </TableCell>
                  <TableCell>
                    <p className="truncate text-sm text-navy-900">{row.contactName || "—"}</p>
                    <p className="truncate text-xs text-sage-500">{row.email || "No email"}</p>
                  </TableCell>
                  <TableCell>
                    <ProspectStatusBadge status={row.status} />
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      {row.research ? (
                        <>
                          <ResearchStatusBadge status={row.research.status} />
                          {row.research.status === "COMPLETED" ? (
                            <span className="text-[11px] text-sage-500">
                              {row.research.confidence}% confidence · {formatRelative(row.lastResearchedAt)}
                            </span>
                          ) : null}
                        </>
                      ) : (
                        <span className="text-xs text-sage-400">Not researched</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    {row.draft ? (
                      <div className="flex flex-col items-start gap-1">
                        <DraftStatusBadge status={row.draft.status} />
                        <span className="max-w-[180px] truncate text-[11px] text-sage-500" title={row.draft.subject}>
                          {row.draft.subject}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-sage-400">No draft</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <PriorityBadge priority={row.priority} />
                  </TableCell>
                  <TableCell className="text-right text-xs text-sage-500">{formatDate(row.createdAt)}</TableCell>
                  <TableCell className="text-right">
                    {canEdit ? (
                      <ProspectFormDialog
                        prospect={{
                          id: row.id,
                          companyName: row.companyName,
                          contactName: row.contactName,
                          decisionMakerRole: row.decisionMakerRole,
                          email: row.email,
                          website: row.website,
                          linkedinUrl: row.linkedinUrl,
                          country: row.country,
                          industry: row.industry,
                          companySize: row.companySize,
                          opportunity: row.opportunity,
                          businessEvidence: row.businessEvidence,
                          researchSource: row.researchSource,
                          priority: row.priority,
                          notes: row.notes,
                        }}
                        trigger={
                          <Button variant="ghost" size="sm" className="h-8 px-2 text-xs">
                            <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
                          </Button>
                        }
                      />
                    ) : null}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <div className="flex items-center justify-between border-t border-sage-100 bg-gradient-to-r from-sage-50/80 via-white to-sage-50/60 px-3.5 py-2.5 text-[11px] text-sage-500">
          <span>Showing {rows.length} of {total} prospects</span>
          <span>Select up to {MAX_BULK_RESEARCH} for a research batch</span>
        </div>
      </div>
    </div>
  );
}
