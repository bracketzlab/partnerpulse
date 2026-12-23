"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronDown, ChevronRight, MessageSquareReply, RefreshCw, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  PriorityBadge,
  ProspectStatusBadge,
  RecipientStatusBadge,
  ReplySentimentBadge,
} from "@/components/status-badges";
import { REPLY_SENTIMENT_LABELS } from "@/lib/constants";
import { errorMessage, postJson } from "@/lib/client-api";
import { formatDateTime, formatRelative } from "@/lib/format";

export interface RecipientRow {
  id: string;
  email: string;
  subject: string;
  body: string;
  status: string;
  scheduledAt: string | null;
  lastAttemptAt: string | null;
  sentAt: string | null;
  deliveredAt: string | null;
  bouncedAt: string | null;
  repliedAt: string | null;
  failureReason: string | null;
  retryCount: number;
  maxRetries: number;
  replySentiment: string | null;
  replyExcerpt: string | null;
  prospect: {
    id: string;
    companyName: string;
    contactName: string | null;
    status: string;
    industry: string | null;
    country: string | null;
    priority: string;
  };
  draft: {
    id: string;
    version: number;
    style: string;
    status: string;
    isCurrent: boolean;
    confidenceScore: number;
  } | null;
}

const UNCERTAIN_FAILURE = /not retried automatically|avoid a duplicate email|verify in gmail before retrying/i;

type StatusFilter = "ALL" | "QUEUED" | "SENT" | "DELIVERED" | "REPLIED" | "FAILED" | "OTHER";

const FILTERS: Array<{ key: StatusFilter; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "QUEUED", label: "Queued" },
  { key: "SENT", label: "Sent" },
  { key: "DELIVERED", label: "Delivered" },
  { key: "REPLIED", label: "Replied" },
  { key: "FAILED", label: "Failed" },
  { key: "OTHER", label: "Bounced / unsubscribed / cancelled" },
];

function matchesFilter(row: RecipientRow, filter: StatusFilter) {
  if (filter === "ALL") return true;
  if (filter === "QUEUED") return ["PENDING", "SENDING"].includes(row.status);
  if (filter === "SENT") return row.status === "SENT";
  if (filter === "DELIVERED") return row.status === "DELIVERED";
  if (filter === "REPLIED") return row.status === "REPLIED";
  if (filter === "FAILED") return row.status === "FAILED";
  return ["BOUNCED", "UNSUBSCRIBED", "SKIPPED", "CANCELLED"].includes(row.status);
}

export function RecipientsPanel({
  campaignId,
  campaignStatus,
  recipients,
}: {
  campaignId: string;
  campaignStatus: string;
  recipients: RecipientRow[];
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<StatusFilter>("ALL");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [working, setWorking] = useState<string | null>(null);
  const [replyTarget, setReplyTarget] = useState<RecipientRow | null>(null);
  const [sentiment, setSentiment] = useState("POSITIVE");
  const [excerpt, setExcerpt] = useState("");
  const [retryTarget, setRetryTarget] = useState<RecipientRow | null>(null);

  const counts = useMemo(() => {
    const result: Record<StatusFilter, number> = {
      ALL: recipients.length,
      QUEUED: 0,
      SENT: 0,
      DELIVERED: 0,
      REPLIED: 0,
      FAILED: 0,
      OTHER: 0,
    };
    for (const row of recipients) {
      for (const key of ["QUEUED", "SENT", "DELIVERED", "REPLIED", "FAILED", "OTHER"] as const) {
        if (matchesFilter(row, key)) result[key] += 1;
      }
    }
    return result;
  }, [recipients]);

  const visible = useMemo(() => recipients.filter((row) => matchesFilter(row, filter)), [recipients, filter]);

  function toggleExpanded(id: string) {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function openReply(row: RecipientRow) {
    setReplyTarget(row);
    setSentiment(row.replySentiment && row.replySentiment !== "UNKNOWN" ? row.replySentiment : "POSITIVE");
    setExcerpt(row.replyExcerpt || "");
  }

  async function submitReply() {
    if (!replyTarget) return;
    setWorking("reply");
    try {
      await postJson(`/api/campaigns/${campaignId}/recipients/${replyTarget.id}/reply`, {
        sentiment,
        excerpt: excerpt.trim() || null,
      });
      toast.success(`Reply logged for ${replyTarget.prospect.companyName}.`);
      setReplyTarget(null);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, "Could not log the reply."));
    } finally {
      setWorking(null);
    }
  }

  async function submitRetry() {
    if (!retryTarget) return;
    setWorking("retry");
    try {
      await postJson(`/api/campaigns/${campaignId}/recipients/${retryTarget.id}/retry`, {});
      toast.success(`Retry queued for ${retryTarget.prospect.companyName}.`);
      setRetryTarget(null);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, "Could not queue the retry."));
      router.refresh();
    } finally {
      setWorking(null);
    }
  }

  const replyAllowed = (row: RecipientRow) => Boolean(row.sentAt) && ["SENT", "DELIVERED", "REPLIED"].includes(row.status);
  const retryAllowed = (row: RecipientRow) =>
    row.status === "FAILED" &&
    ["ACTIVE", "PAUSED", "COMPLETED"].includes(campaignStatus) &&
    !UNCERTAIN_FAILURE.test(row.failureReason || "");

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white shadow-card">
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-navy-950">Recipients</h2>
          <p className="text-xs text-slate-500">
            Snapshot of each queued email and its delivery state. Click a row to see the exact content that was queued.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => router.refresh()}>
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh
        </Button>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-slate-100 bg-slate-50/40 px-4 py-3">
        {FILTERS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setFilter(item.key)}
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
              filter === item.key
                ? "bg-gradient-to-r from-teal-600 to-teal-500 text-white shadow-[0_6px_16px_-8px_rgba(17,184,156,0.85)]"
                : "bg-slate-50 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
            }`}
          >
            {item.label}
            <span className={`rounded-full px-1.5 text-[10px] ${filter === item.key ? "bg-white/15 text-white" : "bg-white text-slate-500"}`}>
              {counts[item.key]}
            </span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-slate-500">
          {recipients.length === 0 ? "This campaign has no recipients." : "No recipients in this view."}
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-8" />
              <TableHead>Prospect</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Timeline</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((row) => {
              const isOpen = expanded.has(row.id);
              const uncertain = UNCERTAIN_FAILURE.test(row.failureReason || "");
              return (
                <RecipientRows
                  key={row.id}
                  row={row}
                  isOpen={isOpen}
                  uncertain={uncertain}
                  canReply={replyAllowed(row)}
                  canRetry={retryAllowed(row)}
                  campaignStatus={campaignStatus}
                  onToggle={() => toggleExpanded(row.id)}
                  onReply={() => openReply(row)}
                  onRetry={() => setRetryTarget(row)}
                />
              );
            })}
          </TableBody>
        </Table>
      )}

      <Dialog
        open={Boolean(replyTarget)}
        onOpenChange={(open) => {
          if (!open && working !== "reply") setReplyTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Log a reply{replyTarget ? ` from ${replyTarget.prospect.companyName}` : ""}</DialogTitle>
            <DialogDescription>
              Record that this recipient replied to {replyTarget?.email}. This updates analytics and the prospect status. It does not
              send anything.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="reply-sentiment">Sentiment</Label>
              <select
                id="reply-sentiment"
                value={sentiment}
                onChange={(event) => setSentiment(event.target.value)}
                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-navy-950 shadow-[inset_0_1px_2px_rgba(10,22,38,0.03)] transition hover:border-slate-300 focus-visible:border-teal-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-500/10"
              >
                {(["POSITIVE", "NEUTRAL", "NEGATIVE", "UNKNOWN"] as const).map((value) => (
                  <option key={value} value={value}>
                    {REPLY_SENTIMENT_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reply-excerpt">Reply excerpt (optional)</Label>
              <Textarea
                id="reply-excerpt"
                value={excerpt}
                onChange={(event) => setExcerpt(event.target.value)}
                rows={3}
                maxLength={2000}
                placeholder="Short quote or summary of what they said"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReplyTarget(null)} disabled={working === "reply"}>
              Cancel
            </Button>
            <Button onClick={submitReply} loading={working === "reply"}>
              <MessageSquareReply className="mr-1.5 h-4 w-4" /> Save reply
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(retryTarget)} onOpenChange={(open) => !working && setRetryTarget(open ? retryTarget : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Retry this failed email?</DialogTitle>
            <DialogDescription>
              PartnerPulse will re-check the source draft, sender account, suppression list and unsubscribe status, then queue the
              same email for another attempt. Provider limits still apply.
            </DialogDescription>
          </DialogHeader>
          {retryTarget ? (
            <div className="rounded-xl border border-slate-200/70 bg-gradient-to-b from-slate-50/90 to-white p-3.5 text-xs leading-relaxed text-slate-600">
              <p className="font-semibold text-navy-900">{retryTarget.prospect.companyName}</p>
              <p className="mt-0.5">
                {retryTarget.email} · {retryTarget.subject}
              </p>
              {retryTarget.failureReason ? <p className="mt-1.5 text-rose-700">{retryTarget.failureReason}</p> : null}
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRetryTarget(null)} disabled={working === "retry"}>
              Cancel
            </Button>
            <Button onClick={submitRetry} loading={working === "retry"}>
              <RotateCcw className="mr-1.5 h-4 w-4" /> Queue retry
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RecipientRows({
  row,
  isOpen,
  uncertain,
  canReply,
  canRetry,
  campaignStatus,
  onToggle,
  onReply,
  onRetry,
}: {
  row: RecipientRow;
  isOpen: boolean;
  uncertain: boolean;
  canReply: boolean;
  canRetry: boolean;
  campaignStatus: string;
  onToggle: () => void;
  onReply: () => void;
  onRetry: () => void;
}) {
  return (
    <>
      <TableRow className={isOpen ? "bg-teal-50/30" : undefined}>
        <TableCell className="align-top">
          <button
            type="button"
            onClick={onToggle}
            aria-label={isOpen ? `Collapse ${row.prospect.companyName}` : `Expand ${row.prospect.companyName}`}
            aria-expanded={isOpen}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
        </TableCell>
        <TableCell className="align-top">
          <Link href={`/prospects/${row.prospect.id}`} className="text-sm font-semibold text-navy-950 hover:text-teal-700 hover:underline">
            {row.prospect.companyName}
          </Link>
          <p className="mt-0.5 text-xs text-slate-500">
            {row.prospect.contactName ? `${row.prospect.contactName} · ` : ""}
            {row.email}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1">
            <ProspectStatusBadge status={row.prospect.status} />
            <PriorityBadge priority={row.prospect.priority} />
            {row.draft ? (
              <Badge variant="outline">
                Draft v{row.draft.version}
                {!row.draft.isCurrent ? " · superseded" : ""}
              </Badge>
            ) : null}
          </div>
        </TableCell>
        <TableCell className="align-top">
          <RecipientStatusBadge status={row.status} />
          {row.failureReason ? (
            <p className={`mt-1.5 max-w-[220px] text-[11px] leading-snug ${uncertain ? "font-medium text-amber-700" : "text-rose-700"}`}>
              {row.failureReason}
            </p>
          ) : null}
          {row.retryCount > 0 ? (
            <p className="mt-1 text-[11px] text-slate-400">
              Retry {row.retryCount}/{row.maxRetries}
            </p>
          ) : null}
        </TableCell>
        <TableCell className="align-top">
          <div className="space-y-0.5 text-[11px] text-slate-500">
            {row.sentAt ? <p>Sent {formatDateTime(row.sentAt)}</p> : null}
            {row.deliveredAt ? <p>Delivered {formatDateTime(row.deliveredAt)}</p> : null}
            {row.bouncedAt ? <p className="text-rose-700">Bounced {formatDateTime(row.bouncedAt)}</p> : null}
            {row.repliedAt ? (
              <p className="flex flex-wrap items-center gap-1 text-teal-700">
                Replied {formatDateTime(row.repliedAt)}
                {row.replySentiment ? <ReplySentimentBadge sentiment={row.replySentiment} /> : null}
              </p>
            ) : null}
            {row.scheduledAt && !row.sentAt ? <p>Queued for {formatDateTime(row.scheduledAt)}</p> : null}
            {row.lastAttemptAt && !row.sentAt ? <p>Last attempt {formatRelative(row.lastAttemptAt)}</p> : null}
          </div>
          {row.replyExcerpt ? (
            <p className="mt-1 max-w-[220px] text-[11px] italic leading-snug text-slate-600">“{row.replyExcerpt}”</p>
          ) : null}
        </TableCell>
        <TableCell className="align-top text-right">
          <div className="flex flex-col items-end gap-1.5">
            {canReply ? (
              <Button variant="outline" size="sm" className="h-7 px-2 text-[11px]" onClick={onReply}>
                <MessageSquareReply className="mr-1 h-3 w-3" /> Log reply
              </Button>
            ) : null}
            {row.status === "FAILED" ? (
              canRetry ? (
                <Button variant="outline" size="sm" className="h-7 px-2 text-[11px]" onClick={onRetry}>
                  <RotateCcw className="mr-1 h-3 w-3" /> Retry
                </Button>
              ) : (
                <span className="max-w-[160px] text-[10px] leading-snug text-slate-400">
                  {uncertain
                    ? "Verify in the sender mailbox before sending again"
                    : ["DRAFT", "STOPPED"].includes(campaignStatus)
                      ? "Retries need an active, paused or completed campaign"
                      : "Not retryable automatically"}
                </span>
              )
            ) : null}
            {!canReply && row.status !== "FAILED" ? <span className="text-[11px] text-slate-300">—</span> : null}
          </div>
        </TableCell>
      </TableRow>
      {isOpen ? (
        <TableRow className="bg-gradient-to-r from-slate-50/80 via-white to-slate-50/60 hover:bg-slate-50/60">
          <TableCell colSpan={5} className="p-0">
            <div className="space-y-3 border-t border-slate-100 px-5 py-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Subject</p>
                <p className="mt-1 text-sm font-medium text-navy-950">{row.subject}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Body snapshot</p>
                <pre className="mt-1 max-h-80 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200/80 bg-white p-3 font-sans text-[13px] leading-relaxed text-navy-900 scrollbar-thin">
                  {row.body}
                </pre>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
                  The compliance footer (sender company, registered postal address, support email and one-click unsubscribe link) is
                  added automatically at send time and is not shown in this snapshot.
                </p>
              </div>
            </div>
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}
