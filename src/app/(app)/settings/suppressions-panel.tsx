"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Ban, RefreshCw, Search, ShieldAlert, Trash2, UserMinus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SuppressionReasonBadge } from "@/components/status-badges";
import { SUPPRESSION_REASON_LABELS, type SuppressionReasonValue } from "@/lib/constants";
import { apiFetch, deleteJson, errorMessage, postJson } from "@/lib/client-api";
import { formatDateTime } from "@/lib/format";

interface SuppressionRow {
  id: string;
  email: string;
  reason: string;
  notes: string | null;
  createdAt: string;
  createdBy: { name: string } | null;
}

interface UnsubscribeRow {
  id: string;
  email: string;
  source: string;
  unsubscribedAt: string;
  prospect: { companyName: string } | null;
}

const REASON_OPTIONS: Array<{ value: SuppressionReasonValue; label: string }> = [
  { value: "MANUAL", label: SUPPRESSION_REASON_LABELS.MANUAL },
  { value: "UNSUBSCRIBED", label: SUPPRESSION_REASON_LABELS.UNSUBSCRIBED },
  { value: "HARD_BOUNCE", label: SUPPRESSION_REASON_LABELS.HARD_BOUNCE },
  { value: "COMPLAINT", label: SUPPRESSION_REASON_LABELS.COMPLAINT },
  { value: "INVALID", label: SUPPRESSION_REASON_LABELS.INVALID },
];

export function SuppressionsPanel({
  initialCounts,
}: {
  initialCounts: { suppressionCount: number; unsubscribeCount: number };
}) {
  const [suppressions, setSuppressions] = useState<SuppressionRow[]>([]);
  const [unsubscribes, setUnsubscribes] = useState<UnsubscribeRow[]>([]);
  const [counts, setCounts] = useState(initialCounts);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const [email, setEmail] = useState("");
  const [reason, setReason] = useState<SuppressionReasonValue>("MANUAL");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const load = useCallback(async (query: string) => {
    setLoadError(null);
    try {
      const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
      const data = await apiFetch<{ suppressions: SuppressionRow[]; unsubscribes: UnsubscribeRow[] }>(`/api/suppressions${qs}`);
      setSuppressions(data.suppressions);
      setUnsubscribes(data.unsubscribes);
      if (!query.trim()) {
        setCounts({ suppressionCount: data.suppressions.length, unsubscribeCount: data.unsubscribes.length });
      }
    } catch (error) {
      setLoadError(errorMessage(error, "Could not load the suppression list."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void load(search), 250);
    return () => clearTimeout(timer);
  }, [search, load]);

  async function addSuppression(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    const trimmed = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
      setFormError("Enter a valid email address to suppress.");
      return;
    }
    setAdding(true);
    try {
      await postJson("/api/suppressions", { email: trimmed, reason, notes: notes.trim() || null });
      toast.success(`${trimmed} added to the suppression list. Queued emails to this address were skipped.`);
      setEmail("");
      setNotes("");
      setReason("MANUAL");
      await load(search);
    } catch (error) {
      setFormError(errorMessage(error, "Could not add this address to the suppression list."));
    } finally {
      setAdding(false);
    }
  }

  async function removeSuppression(row: SuppressionRow) {
    setRemovingId(row.id);
    try {
      await deleteJson(`/api/suppressions/${row.id}`);
      toast.success(`${row.email} removed from the suppression list.`);
      await load(search);
    } catch (error) {
      toast.error(errorMessage(error, "Could not remove this suppression entry."));
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <Card className="overflow-hidden">
      <div aria-hidden className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-emerald-500 via-emerald-400 to-transparent" />
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100"><Ban className="h-3.5 w-3.5" /></span> Suppression list &amp; unsubscribes
          </CardTitle>
          <CardDescription>
            Suppressed and unsubscribed addresses are never emailed, even if they are imported again or added to a campaign. Unsubscribe
            requests are permanent.
          </CardDescription>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 text-[11px]">
          <span className="rounded-full border border-sage-200/80 bg-sage-50 px-2.5 py-1 font-medium text-sage-600">
            {counts.suppressionCount} suppressed
          </span>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700 ring-1 ring-emerald-200/80">
            {counts.unsubscribeCount} unsubscribed
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <form onSubmit={addSuppression} className="space-y-3 rounded-2xl border border-sage-200/80 bg-gradient-to-b from-sage-50/80 to-white p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-navy-950">
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-100/70 text-emerald-700 ring-1 ring-emerald-200/60"><ShieldAlert className="h-3.5 w-3.5" /></span> Add an address to the suppression list
          </p>
          <div className="grid gap-3 md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.8fr)_minmax(0,1.4fr)_auto] md:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="suppression-email">Email address *</Label>
              <Input
                id="suppression-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="person@company.com"
                maxLength={254}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="suppression-reason">Reason</Label>
              <select
                id="suppression-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value as SuppressionReasonValue)}
                className="h-9 w-full rounded-xl border border-sage-200 bg-white px-3.5 text-sm text-navy-950 shadow-[inset_0_1px_2px_rgba(10,22,38,0.03)] transition hover:border-sage-300 focus-visible:border-emerald-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/10"
              >
                {REASON_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="suppression-notes">Notes (optional)</Label>
              <Textarea
                id="suppression-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                rows={1}
                maxLength={500}
                placeholder="e.g. Asked us to stop contacting them by phone"
                className="min-h-9"
              />
            </div>
            <Button type="submit" size="sm" loading={adding} className="h-9">
              Suppress address
            </Button>
          </div>
          {formError ? (
            <p role="alert" className="rounded-xl border border-rose-200/80 bg-rose-50/80 px-3 py-2 text-xs text-rose-800">
              {formError}
            </p>
          ) : null}
          <p className="text-[11px] leading-relaxed text-sage-500">
            Adding an address here immediately skips any queued campaign emails to it. If the address has already unsubscribed itself, it
            is already permanently suppressed and cannot be re-enabled.
          </p>
        </form>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sage-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search suppressed addresses…"
              className="h-9 pl-8 text-sm"
              aria-label="Search suppression list"
            />
          </div>
          <Button variant="ghost" size="sm" onClick={() => void load(search)}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh
          </Button>
        </div>

        {loadError ? (
          <p role="alert" className="rounded-xl border border-rose-200/80 bg-rose-50/80 px-3 py-2 text-sm text-rose-800">
            {loadError}
          </p>
        ) : null}

        <div>
          <h4 className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-sage-400">
            Suppression entries ({suppressions.length}{search.trim() ? " shown" : ""})
          </h4>
          {loading ? (
            <div className="h-28 animate-pulse rounded-2xl border border-sage-200/80 bg-sage-50/70" />
          ) : suppressions.length === 0 ? (
            <p className="rounded-xl border border-dashed border-sage-300/80 bg-sage-50/40 p-5 text-center text-sm text-sage-500">
              {search.trim() ? `No suppression entries match “${search.trim()}”.` : "No addresses are suppressed yet."}
            </p>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-sage-200/80 shadow-card">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Email</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Notes</TableHead>
                    <TableHead>Added</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {suppressions.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-medium text-navy-950">{row.email}</TableCell>
                      <TableCell>
                        <SuppressionReasonBadge reason={row.reason} />
                      </TableCell>
                      <TableCell className="max-w-[260px] text-xs text-sage-600">{row.notes || <span className="text-sage-300">—</span>}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-sage-500">
                        {formatDateTime(row.createdAt)}
                        {row.createdBy?.name ? <span className="block text-[11px] text-sage-400">by {row.createdBy.name}</span> : null}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                          onClick={() => removeSuppression(row)}
                          loading={removingId === row.id}
                          disabled={removingId !== null}
                        >
                          <Trash2 className="mr-1 h-3.5 w-3.5" /> Remove
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        <div>
          <h4 className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-sage-400">
            <UserMinus className="h-3.5 w-3.5 text-emerald-700" /> Permanent unsubscribe requests ({unsubscribes.length}
            {search.trim() ? " shown" : ""})
          </h4>
          {loading ? (
            <div className="h-20 animate-pulse rounded-2xl border border-sage-200/80 bg-sage-50/70" />
          ) : unsubscribes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-sage-300/80 bg-sage-50/40 p-5 text-center text-sm text-sage-500">
              {search.trim() ? `No unsubscribe requests match “${search.trim()}”.` : "No one has unsubscribed yet. Requests arrive via the unsubscribe link in each email."}
            </p>
          ) : (
            <ul className="divide-y divide-sage-100 rounded-2xl border border-sage-200/80 bg-white shadow-card">
              {unsubscribes.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 transition hover:bg-sage-50/50">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-navy-950">{row.email}</p>
                    <p className="text-[11px] text-sage-500">
                      {row.prospect?.companyName ? `${row.prospect.companyName} · ` : ""}
                      {row.source === "ONE_CLICK" ? "One-click unsubscribe" : row.source === "LINK" ? "Unsubscribe page" : row.source}
                      {" · "}
                      {formatDateTime(row.unsubscribedAt)}
                    </p>
                  </div>
                  <BadgePermanent />
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-[11px] leading-relaxed text-sage-500">
            Unsubscribe records are kept permanently so a person who opted out can never be contacted again by this workspace, even if
            their address is re-imported or re-added manually.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function BadgePermanent() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 ring-1 ring-emerald-200">
      <ShieldAlert className="h-3 w-3" /> Permanent
    </span>
  );
}
