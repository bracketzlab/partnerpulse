"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, ArrowLeft, CheckCircle2, Search, Send, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AccountStatusBadge, PriorityBadge, ProviderBadge, ProspectStatusBadge } from "@/components/status-badges";
import { ACCOUNT_LIMIT_GUARDRAILS, emailStyleLabel, type ProviderValue } from "@/lib/constants";
import { apiFetch, errorMessage, postJson } from "@/lib/client-api";

export interface WizardAccount {
  id: string;
  provider: string;
  email: string;
  displayName: string;
  status: string;
  isDefault: boolean;
  dailyLimit: number;
  hourlyLimit: number;
  minIntervalSeconds: number;
}

interface EligibleProspect {
  id: string;
  companyName: string;
  contactName: string | null;
  email: string;
  country: string | null;
  industry: string | null;
  priority: string;
  status: string;
  emailDraftId: string;
  subject: string;
  draftStyle: string;
  confidenceScore: number;
  draftVersion: number;
}

export function CampaignWizard({
  accounts,
  complianceConfigured,
  timezone,
}: {
  accounts: WizardAccount[];
  complianceConfigured: boolean;
  timezone: string;
}) {
  const router = useRouter();
  const connectedAccounts = useMemo(() => accounts.filter((account) => account.status === "CONNECTED"), [accounts]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [accountId, setAccountId] = useState(connectedAccounts[0]?.id || accounts[0]?.id || "");
  const [dailyLimit, setDailyLimit] = useState("");
  const [hourlyLimit, setHourlyLimit] = useState("");
  const [minIntervalSeconds, setMinIntervalSeconds] = useState("");

  const [prospects, setProspects] = useState<EligibleProspect[]>([]);
  const [loadingProspects, setLoadingProspects] = useState(true);
  const [prospectError, setProspectError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const selectedAccount = accounts.find((account) => account.id === accountId) || null;

  function applyAccountDefaults(account: WizardAccount | null) {
    if (!account) return;
    const guardrail = ACCOUNT_LIMIT_GUARDRAILS[account.provider as ProviderValue] ?? ACCOUNT_LIMIT_GUARDRAILS.GMAIL;
    setDailyLimit(String(Math.min(account.dailyLimit, guardrail.maxDaily)));
    setHourlyLimit(String(Math.min(account.hourlyLimit, guardrail.maxHourly, account.dailyLimit)));
    setMinIntervalSeconds(String(Math.max(account.minIntervalSeconds, guardrail.minIntervalSeconds)));
  }

  useEffect(() => {
    applyAccountDefaults(connectedAccounts[0] || accounts[0] || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoadingProspects(true);
      setProspectError(null);
      try {
        const qs = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : "";
        const data = await apiFetch<{ prospects: EligibleProspect[] }>(`/api/campaigns/eligible-prospects${qs}`);
        if (cancelled) return;
        setProspects(data.prospects);
      } catch (error) {
        if (cancelled) return;
        setProspectError(errorMessage(error, "Could not load eligible prospects."));
      } finally {
        if (!cancelled) setLoadingProspects(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search]);

  const allVisibleSelected = prospects.length > 0 && prospects.every((prospect) => selected.has(prospect.id));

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
      const next = new Set(previous);
      if (allVisibleSelected) {
        for (const prospect of prospects) next.delete(prospect.id);
      } else {
        for (const prospect of prospects) next.add(prospect.id);
      }
      return next;
    });
  }

  const limitsHelp = useMemo(() => {
    if (!selectedAccount) return null;
    const guardrail = ACCOUNT_LIMIT_GUARDRAILS[selectedAccount.provider as ProviderValue] ?? ACCOUNT_LIMIT_GUARDRAILS.GMAIL;
    return {
      maxDaily: Math.min(selectedAccount.dailyLimit, guardrail.maxDaily),
      maxHourly: Math.min(selectedAccount.hourlyLimit, guardrail.maxHourly),
      minInterval: Math.max(selectedAccount.minIntervalSeconds, guardrail.minIntervalSeconds),
    };
  }, [selectedAccount]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError("Give this campaign a name.");
      return;
    }
    if (!selectedAccount) {
      setFormError("Choose a sender account.");
      return;
    }
    if (selectedAccount.status !== "CONNECTED") {
      setFormError(`Sender account ${selectedAccount.email} needs to be reconnected before it can be used. Add or reconnect an account in Email Accounts.`);
      return;
    }
    if (selected.size === 0) {
      setFormError("Select at least one prospect with an approved email.");
      return;
    }
    const daily = Number(dailyLimit);
    const hourly = Number(hourlyLimit);
    const interval = Number(minIntervalSeconds);
    if (!Number.isInteger(daily) || daily < 1 || !Number.isInteger(hourly) || hourly < 1 || !Number.isInteger(interval) || interval < 0) {
      setFormError("Limits and interval must be whole numbers of at least 1 (interval can be 0 only when permitted).");
      return;
    }
    if (hourly > daily) {
      setFormError("Hourly limit cannot be higher than the daily limit.");
      return;
    }
    if (limitsHelp && (daily > limitsHelp.maxDaily || hourly > limitsHelp.maxHourly)) {
      setFormError(`Limits cannot exceed this account's caps (${limitsHelp.maxDaily}/day, ${limitsHelp.maxHourly}/hour).`);
      return;
    }
    if (limitsHelp && interval < limitsHelp.minInterval) {
      setFormError(`Minimum interval for this account is ${limitsHelp.minInterval} seconds.`);
      return;
    }
    setSubmitting(true);
    try {
      const result = await postJson<{ campaign: { id: string } }>("/api/campaigns", {
        name: name.trim(),
        description: description.trim() || null,
        emailAccountId: selectedAccount.id,
        prospectIds: Array.from(selected),
        dailyLimit: daily,
        hourlyLimit: hourly,
        minIntervalSeconds: interval,
      });
      toast.success("Draft campaign created. Review it, then start or schedule sending.");
      router.push(`/campaigns/${result.campaign.id}`);
    } catch (error) {
      setFormError(errorMessage(error, "Could not create the campaign."));
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {!complianceConfigured ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/80 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="text-sm font-semibold text-amber-900">Compliance address is not configured yet</p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-amber-800">
                You can save a draft campaign, but it cannot be started until Settings → Sender &amp; compliance has a registered
                postal address.
              </p>
            </div>
          </div>
          <Button asChild size="sm" variant="outline" className="shrink-0 border-amber-300 bg-white text-amber-900 hover:bg-amber-100">
            <Link href="/settings">Complete settings</Link>
          </Button>
        </div>
      ) : null}

      {formError ? (
        <div role="alert" className="rounded-2xl border border-rose-200/80 bg-rose-50/80 px-4 py-3 text-sm text-rose-800">
          {formError}
        </div>
      ) : null}

      {connectedAccounts.length === 0 ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-rose-200/80 bg-rose-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <p className="text-sm font-semibold text-rose-900">No connected sender account</p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-rose-800">
                Connect Gmail (OAuth) or add a verified Resend sender in Email Accounts before creating a campaign.
              </p>
            </div>
          </div>
          <Button asChild size="sm" variant="outline" className="shrink-0 border-rose-300 bg-white text-rose-900 hover:bg-rose-100">
            <Link href="/email-accounts">Email Accounts</Link>
          </Button>
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Campaign details</CardTitle>
              <CardDescription>Name it so your team can recognise it later.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="campaign-name">Campaign name *</Label>
                <Input
                  id="campaign-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={120}
                  placeholder="e.g. Q1 logistics outreach — Australia"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="campaign-description">Description (optional)</Label>
                <Textarea
                  id="campaign-description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  rows={2}
                  maxLength={1000}
                  placeholder="Goal, audience or notes for your team"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Sender account</CardTitle>
              <CardDescription>Only connected accounts can send. Credentials are stored encrypted at rest.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {accounts.length === 0 ? (
                <p className="rounded-xl border border-dashed border-sage-300/80 bg-sage-50/40 p-4 text-sm text-sage-500">
                  No sender accounts yet.{" "}
                  <Link href="/email-accounts" className="font-medium text-emerald-700 hover:underline">
                    Add one in Email Accounts
                  </Link>
                  .
                </p>
              ) : (
                <div className="space-y-2">
                  {accounts.map((account) => {
                    const active = accountId === account.id;
                    const disabled = account.status !== "CONNECTED";
                    return (
                      <label
                        key={account.id}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                          active
                            ? "border-emerald-400 bg-emerald-50/60 shadow-sm ring-2 ring-emerald-500/15"
                            : "border-sage-200/80 bg-white hover:border-emerald-300 hover:bg-emerald-50/30"
                        } ${disabled ? "cursor-not-allowed opacity-65" : ""}`}
                      >
                        <input
                          type="radio"
                          name="emailAccountId"
                          className="mt-1 h-4 w-4 accent-emerald-600"
                          checked={active}
                          disabled={disabled}
                          onChange={() => {
                            setAccountId(account.id);
                            setDailyLimit(String(Math.min(account.dailyLimit, (ACCOUNT_LIMIT_GUARDRAILS[account.provider as ProviderValue] ?? ACCOUNT_LIMIT_GUARDRAILS.GMAIL).maxDaily)));
                            setHourlyLimit(String(Math.min(account.hourlyLimit, (ACCOUNT_LIMIT_GUARDRAILS[account.provider as ProviderValue] ?? ACCOUNT_LIMIT_GUARDRAILS.GMAIL).maxHourly, account.dailyLimit)));
                            setMinIntervalSeconds(String(Math.max(account.minIntervalSeconds, (ACCOUNT_LIMIT_GUARDRAILS[account.provider as ProviderValue] ?? ACCOUNT_LIMIT_GUARDRAILS.GMAIL).minIntervalSeconds)));
                          }}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-medium text-navy-950">{account.displayName}</span>
                            <ProviderBadge provider={account.provider} />
                            <AccountStatusBadge status={account.status} />
                            {account.isDefault ? <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">Default</span> : null}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-sage-500">{account.email}</span>
                          <span className="mt-0.5 block text-[11px] text-sage-400">
                            Account limits: {account.dailyLimit}/day · {account.hourlyLimit}/hour · {account.minIntervalSeconds}s min interval
                            {disabled ? " · reconnect required before use" : ""}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
              {accounts.length > 0 && connectedAccounts.length === 0 ? (
                <p className="text-[12px] leading-relaxed text-rose-700">
                  None of your sender accounts are connected right now.{" "}
                  <Link href="/email-accounts" className="font-medium underline">
                    Reconnect an account
                  </Link>{" "}
                  to create a usable campaign.
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Sending pace</CardTitle>
              <CardDescription>
                Campaign limits can be lower than the account limits, never higher. Effective limits use the lower of campaign, account
                and provider guardrails. Timezone: {timezone}.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="daily-limit">Daily limit</Label>
                  <Input
                    id="daily-limit"
                    type="number"
                    min={1}
                    max={limitsHelp?.maxDaily ?? 5000}
                    value={dailyLimit}
                    onChange={(event) => setDailyLimit(event.target.value)}
                    required
                  />
                  {limitsHelp ? <p className="text-[11px] text-sage-400">Max {limitsHelp.maxDaily}/day</p> : null}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="hourly-limit">Hourly limit</Label>
                  <Input
                    id="hourly-limit"
                    type="number"
                    min={1}
                    max={limitsHelp?.maxHourly ?? 1000}
                    value={hourlyLimit}
                    onChange={(event) => setHourlyLimit(event.target.value)}
                    required
                  />
                  {limitsHelp ? <p className="text-[11px] text-sage-400">Max {limitsHelp.maxHourly}/hour</p> : null}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="min-interval">Min interval (seconds)</Label>
                  <Input
                    id="min-interval"
                    type="number"
                    min={limitsHelp?.minInterval ?? 0}
                    max={3600}
                    value={minIntervalSeconds}
                    onChange={(event) => setMinIntervalSeconds(event.target.value)}
                    required
                  />
                  {limitsHelp ? <p className="text-[11px] text-sage-400">At least {limitsHelp.minInterval}s</p> : null}
                </div>
              </div>
              <p className="rounded-xl border border-sage-200/60 bg-gradient-to-b from-sage-50/90 to-white px-3.5 py-2.5 text-[12px] leading-relaxed text-sage-500">
                Limits are rolling: PartnerPulse counts sends in the last hour and last 24 hours before every send, and spaces
                individual emails by at least the interval you set. Sending pauses automatically if the provider reports repeated
                authentication or temporary failures.
              </p>
            </CardContent>
          </Card>
        </div>

        <Card className="flex flex-col">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-4 w-4 text-emerald-700" /> Select approved prospects
            </CardTitle>
            <CardDescription>
              Only prospects with a valid email, a current approved draft, and no suppression, unsubscribe or active queue in another
              campaign are shown. Emails are copied into the campaign at creation — later draft edits require a new campaign.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col">
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sage-400" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search eligible prospects…"
                  className="h-9 pl-8 text-sm"
                  aria-label="Search eligible prospects"
                />
              </div>
              <label className="flex shrink-0 items-center gap-2 rounded-xl border border-sage-200/80 bg-white px-3 py-2 text-xs font-medium text-sage-600 shadow-sm">
                <Checkbox
                  checked={allVisibleSelected}
                  onChange={toggleAll}
                  disabled={prospects.length === 0}
                  aria-label="Select all eligible prospects shown"
                />
                Select shown
              </label>
            </div>

            {selected.size > 0 ? (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/90 via-emerald-50/50 to-white px-3.5 py-2.5 text-xs text-emerald-900 shadow-sm">
                <span>
                  <strong>{selected.size}</strong> prospect{selected.size === 1 ? "" : "s"} selected for this campaign
                </span>
                <button type="button" onClick={() => setSelected(new Set())} className="font-medium underline hover:no-underline">
                  Clear selection
                </button>
              </div>
            ) : null}

            {prospectError ? (
              <div className="rounded-xl border border-rose-200/80 bg-rose-50/80 p-4 text-sm text-rose-800">{prospectError}</div>
            ) : loadingProspects ? (
              <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-sage-300/80 bg-sage-50/40 p-10 text-sm text-sage-500">
                Loading eligible prospects…
              </div>
            ) : prospects.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-sage-300/80 bg-sage-50/40 p-10 text-center">
                <CheckCircle2 className="mb-2 h-5 w-5 text-sage-400" />
                <p className="text-sm font-semibold text-navy-950">
                  {search.trim() ? "No eligible prospects match your search" : "No eligible prospects yet"}
                </p>
                <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-sage-500">
                  A prospect becomes eligible after research completes with evidence and you approve a current email draft. Prospects
                  already queued in another campaign are excluded.
                </p>
                <div className="mt-3 flex gap-2">
                  <Button asChild size="sm" variant="outline" type="button">
                    <Link href="/ai-research">AI Research</Link>
                  </Button>
                  <Button asChild size="sm" variant="outline" type="button">
                    <Link href="/email-generator">Email Generator</Link>
                  </Button>
                </div>
              </div>
            ) : (
              <ul className="max-h-[600px] space-y-2 overflow-y-auto pr-1 scrollbar-thin">
                {prospects.map((prospect) => {
                  const checked = selected.has(prospect.id);
                  return (
                    <li
                      key={prospect.id}
                      className={`rounded-xl border p-3.5 transition ${
                        checked
                          ? "border-emerald-300 bg-emerald-50/50 shadow-[inset_2px_0_0_rgb(20,184,166)]"
                          : "border-sage-200/80 bg-white hover:border-emerald-200 hover:bg-sage-50/50"
                      }`}
                    >
                      <label className="flex cursor-pointer items-start gap-3">
                        <Checkbox
                          checked={checked}
                          onChange={() => toggle(prospect.id)}
                          aria-label={`Select ${prospect.companyName}`}
                          className="mt-1"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-sm font-semibold text-navy-950">{prospect.companyName}</span>
                            <PriorityBadge priority={prospect.priority} />
                            <ProspectStatusBadge status={prospect.status} />
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                              Draft {prospect.confidenceScore}%
                            </span>
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-sage-500">
                            {prospect.contactName || "No verified contact name"} · {prospect.email}
                            {prospect.industry || prospect.country ? ` · ${[prospect.industry, prospect.country].filter(Boolean).join(", ")}` : ""}
                          </span>
                          <span className="mt-1 block truncate text-[12px] text-sage-600">
                            <span className="font-medium text-sage-500">Subject:</span> {prospect.subject}
                          </span>
                          <span className="mt-0.5 block text-[11px] text-sage-400">
                            Approved v{prospect.draftVersion} · {emailStyleLabel(prospect.draftStyle)}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sage-200/80 bg-white/90 px-4 py-3.5 shadow-elevated backdrop-blur-xl">
        <div className="text-xs text-sage-500">
          {selectedAccount ? (
            <>
              Sending from <strong className="text-navy-900">{selectedAccount.displayName}</strong> ({selectedAccount.email}) to{" "}
              <strong className="text-navy-900">{selected.size}</strong> prospect{selected.size === 1 ? "" : "s"}
            </>
          ) : (
            "Select a connected sender account"
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" type="button">
            <Link href="/campaigns">
              <ArrowLeft className="mr-1.5 h-4 w-4" /> Cancel
            </Link>
          </Button>
          <Button type="submit" loading={submitting} disabled={connectedAccounts.length === 0 || selected.size === 0}>
            <Send className="mr-1.5 h-4 w-4" /> Create draft campaign
          </Button>
        </div>
      </div>
    </form>
  );
}
