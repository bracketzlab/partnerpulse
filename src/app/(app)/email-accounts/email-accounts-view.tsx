"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertTriangle,
  AtSign,
  CheckCircle2,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AccountStatusBadge, ProviderBadge } from "@/components/status-badges";
import { ACCOUNT_LIMIT_GUARDRAILS } from "@/lib/constants";
import { apiFetch, deleteJson, errorMessage, patchJson, postJson } from "@/lib/client-api";
import { formatDateTime, formatRelative } from "@/lib/format";
import { isAdminRole, type AppRole } from "@/lib/roles";

interface SafeAccount {
  id: string;
  provider: "GMAIL" | "RESEND" | "SMTP";
  email: string;
  displayName: string;
  status: string;
  isDefault: boolean;
  dailyLimit: number;
  hourlyLimit: number;
  minIntervalSeconds: number;
  nextSendAt: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
  campaignCount: number;
}

interface Capabilities {
  gmailOAuth: boolean;
  resend: boolean;
  smtp: boolean;
  aiProvider: string;
}

interface FormState {
  displayName: string;
  email: string;
  apiKey: string;
  dailyLimit: string;
  hourlyLimit: string;
  minIntervalSeconds: string;
  isDefault: boolean;
}

const EMPTY_FORM: FormState = {
  displayName: "",
  email: "",
  apiKey: "",
  dailyLimit: "",
  hourlyLimit: "",
  minIntervalSeconds: "",
  isDefault: false,
};

export function EmailAccountsView({
  role,
  initialCapabilities,
}: {
  role: AppRole;
  initialCapabilities: Capabilities;
}) {
  const isAdmin = isAdminRole(role);
  const [accounts, setAccounts] = useState<SafeAccount[]>([]);
  const [capabilities, setCapabilities] = useState<Capabilities>(initialCapabilities);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [working, setWorking] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<SafeAccount | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SafeAccount | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const data = await apiFetch<{ accounts: SafeAccount[]; capabilities: Capabilities }>("/api/email-accounts");
      setAccounts(data.accounts);
      setCapabilities(data.capabilities);
    } catch (error) {
      setLoadError(errorMessage(error, "Could not load email accounts."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Show the OAuth callback result once, then clean the URL.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get("connected");
    const error = params.get("error");
    if (connected) {
      setNotice({ tone: "success", message: `Gmail account ${connected} is connected and ready to send.` });
    } else if (error) {
      setNotice({ tone: "error", message: error });
    }
    if (connected || error) {
      params.delete("connected");
      params.delete("error");
      const query = params.toString();
      window.history.replaceState({}, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
    }
  }, []);

  function openAdd() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setDialogOpen(true);
  }

  function openEdit(account: SafeAccount) {
    setEditing(account);
    setForm({
      displayName: account.displayName,
      email: account.email,
      apiKey: "",
      dailyLimit: String(account.dailyLimit),
      hourlyLimit: String(account.hourlyLimit),
      minIntervalSeconds: String(account.minIntervalSeconds),
      isDefault: account.isDefault,
    });
    setFormError(null);
    setDialogOpen(true);
  }

  async function connectGmail() {
    setWorking("connect-gmail");
    setNotice(null);
    try {
      const data = await apiFetch<{ url: string }>("/api/email-accounts/gmail/connect");
      window.location.href = data.url;
    } catch (error) {
      setNotice({ tone: "error", message: errorMessage(error, "Could not start the Gmail connection. Check that Gmail OAuth is configured.") });
      setWorking(null);
    }
  }

  async function setDefault(account: SafeAccount) {
    setWorking(`default-${account.id}`);
    try {
      await patchJson(`/api/email-accounts/${account.id}`, { isDefault: true });
      toast.success(`${account.email} is now the default sender.`);
      await load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not update the default sender."));
    } finally {
      setWorking(null);
    }
  }

  async function syncGmail(account: SafeAccount) {
    setWorking(`sync-${account.id}`);
    try {
      const result = await postJson<{ message: string }>(`/api/email-accounts/${account.id}/sync`, {});
      toast.success(result.message || "Mailbox checked for replies.");
      await load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not check the mailbox for replies."));
    } finally {
      setWorking(null);
    }
  }

  async function removeAccount() {
    if (!deleteTarget) return;
    setWorking("delete");
    try {
      await deleteJson(`/api/email-accounts/${deleteTarget.id}`);
      toast.success(`Removed ${deleteTarget.email}.`);
      setDeleteTarget(null);
      await load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not delete this email account."));
    } finally {
      setWorking(null);
    }
  }

  async function submitForm(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    const guardrail = ACCOUNT_LIMIT_GUARDRAILS.RESEND;
    const daily = form.dailyLimit.trim() === "" ? undefined : Number(form.dailyLimit);
    const hourly = form.hourlyLimit.trim() === "" ? undefined : Number(form.hourlyLimit);
    const interval = form.minIntervalSeconds.trim() === "" ? undefined : Number(form.minIntervalSeconds);

    if (!form.displayName.trim()) return setFormError("Enter a display name for this sender.");
    if (!editing) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) return setFormError("Enter a valid sender email address.");
      if (!form.apiKey.trim().startsWith("re_")) return setFormError("Resend API keys start with re_.");
      if (daily !== undefined && (!Number.isInteger(daily) || daily < 1 || daily > guardrail.maxDaily)) {
        return setFormError(`Daily limit must be between 1 and ${guardrail.maxDaily} for Resend.`);
      }
      if (hourly !== undefined && (!Number.isInteger(hourly) || hourly < 1 || hourly > guardrail.maxHourly)) {
        return setFormError(`Hourly limit must be between 1 and ${guardrail.maxHourly} for Resend.`);
      }
      if (interval !== undefined && (!Number.isInteger(interval) || interval < guardrail.minIntervalSeconds)) {
        return setFormError(`Minimum interval must be at least ${guardrail.minIntervalSeconds} seconds for Resend.`);
      }
    } else {
      if (form.apiKey.trim() && !form.apiKey.trim().startsWith("re_")) return setFormError("Resend API keys start with re_.");
      if (daily !== undefined && (!Number.isInteger(daily) || daily < 1 || daily > guardrail.maxDaily)) {
        return setFormError(`Daily limit must be between 1 and ${guardrail.maxDaily} for Resend.`);
      }
      if (hourly !== undefined && (!Number.isInteger(hourly) || hourly < 1 || hourly > guardrail.maxHourly)) {
        return setFormError(`Hourly limit must be between 1 and ${guardrail.maxHourly} for Resend.`);
      }
      if (interval !== undefined && (!Number.isInteger(interval) || interval < guardrail.minIntervalSeconds)) {
        return setFormError(`Minimum interval must be at least ${guardrail.minIntervalSeconds} seconds for Resend.`);
      }
    }

    setWorking("save");
    try {
      if (editing) {
        const payload: Record<string, unknown> = {
          displayName: form.displayName.trim(),
          dailyLimit: daily ?? editing.dailyLimit,
          hourlyLimit: hourly ?? editing.hourlyLimit,
          minIntervalSeconds: interval ?? editing.minIntervalSeconds,
          isDefault: form.isDefault,
        };
        if (form.apiKey.trim()) payload.apiKey = form.apiKey.trim();
        await patchJson(`/api/email-accounts/${editing.id}`, payload);
        toast.success(`Updated ${editing.email}.`);
      } else {
        await postJson("/api/email-accounts", {
          displayName: form.displayName.trim(),
          email: form.email.trim().toLowerCase(),
          apiKey: form.apiKey.trim(),
          ...(daily !== undefined ? { dailyLimit: daily } : {}),
          ...(hourly !== undefined ? { hourlyLimit: hourly } : {}),
          ...(interval !== undefined ? { minIntervalSeconds: interval } : {}),
          isDefault: form.isDefault,
        });
        toast.success("Resend sender added. It is ready once the domain is verified in Resend.");
      }
      setDialogOpen(false);
      await load();
    } catch (error) {
      setFormError(errorMessage(error, "Could not save this sender account."));
    } finally {
      setWorking(null);
    }
  }

  return (
    <div className="space-y-5">
      {notice ? (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm shadow-sm ${
            notice.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <span className="flex items-start gap-2">
            {notice.tone === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            {notice.message}
          </span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss message" className="opacity-60 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sage-200/80 bg-gradient-to-r from-white via-white to-emerald-50/30 p-4 shadow-card">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-sage-600">Available providers:</span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ring-1 ${
              capabilities.gmailOAuth ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-sage-50 text-sage-500 ring-sage-200"
            }`}
          >
            <Link2 className="h-3 w-3" /> Gmail OAuth {capabilities.gmailOAuth ? "ready" : "not configured"}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-800 ring-1 ring-emerald-200">
            <AtSign className="h-3 w-3" /> Resend API key
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ring-1 ${
              capabilities.smtp ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-sage-50 text-sage-500 ring-sage-200"
            }`}
          >
            <AtSign className="h-3 w-3" /> SMTP {capabilities.smtp ? "ready" : "not configured"}
          </span>
        </div>
        {isAdmin ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={connectGmail}
              loading={working === "connect-gmail"}
              disabled={!capabilities.gmailOAuth || working !== null}
              title={!capabilities.gmailOAuth ? "Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_OAUTH_REDIRECT_URI to enable Gmail OAuth" : undefined}
            >
              <Link2 className="mr-1.5 h-3.5 w-3.5" /> Connect Gmail
            </Button>
            <Button size="sm" onClick={openAdd} disabled={working !== null}>
              <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Resend sender
            </Button>
          </div>
        ) : null}
      </div>

      {!capabilities.gmailOAuth ? (
        <p className="rounded-2xl border border-sage-200/70 bg-gradient-to-r from-sage-50/80 via-white to-sage-50/50 px-4 py-2.5 text-xs leading-relaxed text-sage-600">
          <strong>Gmail OAuth is not configured on this server.</strong> Add GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and
          GOOGLE_OAUTH_REDIRECT_URI to enable &ldquo;Connect Gmail&rdquo;. Resend senders can be added with an API key at any time.
        </p>
      ) : null}

      {!isAdmin ? (
        <p className="rounded-2xl border border-sage-200/70 bg-gradient-to-r from-sage-50/80 via-white to-sage-50/50 px-4 py-2.5 text-xs leading-relaxed text-sage-600">
          You can view sender accounts and their status. Only an administrator can connect, edit or remove sending accounts.
        </p>
      ) : null}

      {loadError ? (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 sm:flex-row sm:items-center sm:justify-between">
          <span>{loadError}</span>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Try again
          </Button>
        </div>
      ) : null}

      {loading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {[0, 1].map((item) => (
            <div key={item} className="h-60 animate-pulse rounded-2xl border border-sage-200/80 bg-white shadow-card" />
          ))}
        </div>
      ) : accounts.length === 0 && !loadError ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-sage-300/80 bg-white/70 px-6 py-16 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-50 to-emerald-100/70 text-emerald-700 ring-1 ring-emerald-200/60">
            <AtSign className="h-6 w-6" />
          </span>
          <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-navy-950">No sender accounts connected</h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-sage-500">
            Connect a Gmail mailbox with OAuth or add a verified Resend sender. Campaigns cannot start until a connected account is
            selected, and credentials are encrypted before they touch the database.
          </p>
          {isAdmin ? (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button size="sm" onClick={connectGmail} disabled={!capabilities.gmailOAuth || working !== null}>
                <Link2 className="mr-1.5 h-3.5 w-3.5" /> Connect Gmail
              </Button>
              <Button size="sm" variant="outline" onClick={openAdd} disabled={working !== null}>
                <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Resend sender
              </Button>
            </div>
          ) : (
            <p className="mt-3 text-xs text-sage-400">Ask an administrator to connect a sending account.</p>
          )}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {accounts.map((account) => {
            const guardrail = ACCOUNT_LIMIT_GUARDRAILS[account.provider] ?? ACCOUNT_LIMIT_GUARDRAILS.GMAIL;
            const needsAttention = account.status !== "CONNECTED";
            return (
              <Card key={account.id} className={`overflow-hidden ${needsAttention ? "border-amber-200/80" : "border-sage-200/80"}`}>
                <div
                  aria-hidden
                  className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${
                    needsAttention ? "from-amber-400 via-amber-300 to-transparent" : "from-emerald-500 via-emerald-400 to-transparent"
                  }`}
                />
                <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <CardTitle className="truncate text-base">{account.displayName}</CardTitle>
                      <ProviderBadge provider={account.provider} />
                      <AccountStatusBadge status={account.status} />
                      {account.isDefault ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 ring-1 ring-emerald-200">
                          <Star className="h-2.5 w-2.5 fill-current" /> Default
                        </span>
                      ) : null}
                    </div>
                    <CardDescription className="mt-1 truncate text-[13px] text-sage-600">{account.email}</CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {account.lastError ? (
                    <p className="flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-xs leading-relaxed text-amber-900">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" /> {account.lastError}
                    </p>
                  ) : null}

                  <dl className="grid grid-cols-3 gap-2 rounded-xl border border-sage-200/60 bg-gradient-to-b from-sage-50/90 to-white p-3.5 text-center">
                    <div>
                      <dt className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-sage-400">Daily cap</dt>
                      <dd className="mt-0.5 text-sm font-semibold text-navy-950">{account.dailyLimit}/day</dd>
                      <dd className="text-[10px] text-sage-400">max {guardrail.maxDaily}</dd>
                    </div>
                    <div>
                      <dt className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-sage-400">Hourly cap</dt>
                      <dd className="mt-0.5 text-sm font-semibold text-navy-950">{account.hourlyLimit}/hr</dd>
                      <dd className="text-[10px] text-sage-400">max {guardrail.maxHourly}</dd>
                    </div>
                    <div>
                      <dt className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-sage-400">Min interval</dt>
                      <dd className="mt-0.5 text-sm font-semibold text-navy-950">{account.minIntervalSeconds}s</dd>
                      <dd className="text-[10px] text-sage-400">min {guardrail.minIntervalSeconds}s</dd>
                    </div>
                  </dl>

                  <div className="space-y-0.5 text-[11px] text-sage-500">
                    <p>
                      Used by <strong className="text-navy-900">{account.campaignCount}</strong> campaign{account.campaignCount === 1 ? "" : "s"}
                      {account.nextSendAt ? ` · next send ${formatDateTime(account.nextSendAt)}` : ""}
                    </p>
                    {account.lastSyncAt ? <p>Last mailbox sync {formatRelative(account.lastSyncAt)}</p> : null}
                    {account.provider === "GMAIL" && account.status === "CONNECTED" ? (
                      <p>Replies are matched by mailbox sync; opens are not tracked.</p>
                    ) : account.provider === "RESEND" ? (
                      <p>Delivery, bounce and complaint events arrive through the signed Resend webhook.</p>
                    ) : account.provider === "SMTP" ? (
                      <p>Managed by the server SMTP_* environment variables. Sends from the configured mailbox.</p>
                    ) : null}
                  </div>

                  {isAdmin ? (
                    <div className="flex flex-wrap gap-2 border-t border-sage-100/80 pt-3.5">
                      {!account.isDefault ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setDefault(account)}
                          loading={working === `default-${account.id}`}
                          disabled={working !== null}
                        >
                          <Star className="mr-1.5 h-3.5 w-3.5" /> Make default
                        </Button>
                      ) : null}
                      {account.provider === "GMAIL" && account.status === "CONNECTED" ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => syncGmail(account)}
                          loading={working === `sync-${account.id}`}
                          disabled={working !== null}
                        >
                          <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Sync replies
                        </Button>
                      ) : null}
                      {account.provider === "GMAIL" && account.status !== "CONNECTED" ? (
                        <Button variant="outline" size="sm" onClick={connectGmail} loading={working === "connect-gmail"} disabled={!capabilities.gmailOAuth || working !== null}>
                          <Link2 className="mr-1.5 h-3.5 w-3.5" /> Reconnect Gmail
                        </Button>
                      ) : null}
                      {account.provider === "RESEND" ? (
                        <Button variant="outline" size="sm" onClick={() => openEdit(account)} disabled={working !== null}>
                          <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit
                        </Button>
                      ) : null}
                      {account.provider !== "SMTP" ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="ml-auto text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                          onClick={() => setDeleteTarget(account)}
                          disabled={working !== null}
                        >
                          <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Remove
                        </Button>
                      ) : (
                        <span className="ml-auto self-center text-[11px] text-sage-400">Managed via SMTP_* env</span>
                      )}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <ShieldCheck className="h-4 w-4 text-emerald-700" /> Conservative provider guardrails
            </CardTitle>
            <CardDescription>Account and campaign limits can be lower than these ceilings, never higher.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2">
              {(["GMAIL", "RESEND", "SMTP"] as const).map((provider) => {
                const guardrail = ACCOUNT_LIMIT_GUARDRAILS[provider];
                return (
                  <div key={provider} className="rounded-xl border border-sage-200/60 bg-gradient-to-b from-sage-50/80 to-white p-3.5 text-xs">
                    <p className="flex items-center gap-1.5 font-semibold text-navy-950">
                      <ProviderBadge provider={provider} />
                    </p>
                    <ul className="mt-2 space-y-1 text-sage-600">
                      <li>Up to {guardrail.maxDaily} emails / 24h</li>
                      <li>Up to {guardrail.maxHourly} emails / hour</li>
                      <li>At least {guardrail.minIntervalSeconds}s between sends</li>
                      <li className="text-sage-400">Defaults: {guardrail.defaultDaily}/day · {guardrail.defaultHourly}/hr · {guardrail.defaultIntervalSeconds}s</li>
                    </ul>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-sage-500">
              Limits are rolling: PartnerPulse checks sends in the last hour and 24 hours before every email. Every message includes a
              one-click unsubscribe link and your registered postal address from{" "}
              <Link href="/settings" className="font-medium text-emerald-700 hover:underline">
                Settings
              </Link>
              .
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">How connections work</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-[13px] leading-relaxed text-sage-600">
            <p>
              <strong className="text-navy-900">Gmail (OAuth):</strong> you authorise a Google account with send and read access. Access
              and refresh tokens are encrypted at rest. Delivery and bounces are matched from mailbox notifications and reply threads are
              checked by the worker or the Sync replies button.
            </p>
            <p>
              <strong className="text-navy-900">Resend (API key):</strong> add a sender whose domain is verified in Resend. Delivery,
              bounce and complaint events are recorded from signed webhooks at <code className="rounded-md bg-sage-100 px-1.5 py-0.5 text-[11px] text-navy-800">/api/webhooks/resend</code>.
            </p>
            <p>
              <strong className="text-navy-900">SMTP (env):</strong> configured with <code className="rounded-md bg-sage-100 px-1.5 py-0.5 text-[11px] text-navy-800">SMTP_*</code>{" "}
              environment variables. The From address always uses <code className="rounded-md bg-sage-100 px-1.5 py-0.5 text-[11px] text-navy-800">SMTP_FROM_EMAIL</code>.
            </p>
            <p className="rounded-xl border border-sage-200/60 bg-sage-50/70 px-3.5 py-2.5 text-xs text-sage-500">
              Accounts can show <strong>Needs reconnection</strong> when a token expires, is revoked, or credentials cannot be refreshed.
              Campaigns using those accounts will not send until reconnected.
            </p>
          </CardContent>
        </Card>
      </div>

      <Dialog open={dialogOpen} onOpenChange={(open) => !working && setDialogOpen(open)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.email}` : "Add Resend sender"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Update limits or rotate the API key. Leave the API key blank to keep the saved key."
                : "The sender email must belong to a domain verified in your Resend account. The API key is encrypted before storage."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitForm} className="space-y-4">
            {formError ? (
              <p role="alert" className="rounded-xl border border-rose-200/80 bg-rose-50/80 px-3 py-2 text-xs text-rose-800">
                {formError}
              </p>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="account-display-name">Display name *</Label>
                <Input
                  id="account-display-name"
                  value={form.displayName}
                  onChange={(event) => setForm((previous) => ({ ...previous, displayName: event.target.value }))}
                  maxLength={100}
                  placeholder="e.g. Aman at BracketzLab"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="account-email">Sender email *</Label>
                <Input
                  id="account-email"
                  type="email"
                  value={form.email}
                  onChange={(event) => setForm((previous) => ({ ...previous, email: event.target.value }))}
                  disabled={Boolean(editing)}
                  maxLength={254}
                  placeholder="hello@yourdomain.com"
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="account-api-key">{editing ? "New API key (optional)" : "Resend API key *"}</Label>
              <Input
                id="account-api-key"
                type="password"
                autoComplete="off"
                value={form.apiKey}
                onChange={(event) => setForm((previous) => ({ ...previous, apiKey: event.target.value }))}
                placeholder="re_…"
                required={!editing}
              />
              <p className="text-[11px] text-sage-400">Keys start with re_ and are encrypted at rest. They are never displayed again.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="account-daily">Daily limit</Label>
                <Input
                  id="account-daily"
                  type="number"
                  min={1}
                  max={ACCOUNT_LIMIT_GUARDRAILS.RESEND.maxDaily}
                  value={form.dailyLimit}
                  onChange={(event) => setForm((previous) => ({ ...previous, dailyLimit: event.target.value }))}
                  placeholder={String(ACCOUNT_LIMIT_GUARDRAILS.RESEND.defaultDaily)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="account-hourly">Hourly limit</Label>
                <Input
                  id="account-hourly"
                  type="number"
                  min={1}
                  max={ACCOUNT_LIMIT_GUARDRAILS.RESEND.maxHourly}
                  value={form.hourlyLimit}
                  onChange={(event) => setForm((previous) => ({ ...previous, hourlyLimit: event.target.value }))}
                  placeholder={String(ACCOUNT_LIMIT_GUARDRAILS.RESEND.defaultHourly)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="account-interval">Min interval (s)</Label>
                <Input
                  id="account-interval"
                  type="number"
                  min={ACCOUNT_LIMIT_GUARDRAILS.RESEND.minIntervalSeconds}
                  max={3600}
                  value={form.minIntervalSeconds}
                  onChange={(event) => setForm((previous) => ({ ...previous, minIntervalSeconds: event.target.value }))}
                  placeholder={String(ACCOUNT_LIMIT_GUARDRAILS.RESEND.defaultIntervalSeconds)}
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-navy-900">
              <input
                type="checkbox"
                className="h-4 w-4 rounded accent-emerald-600"
                checked={form.isDefault}
                onChange={(event) => setForm((previous) => ({ ...previous, isDefault: event.target.checked }))}
              />
              Use as the default sender for new campaigns
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)} disabled={working === "save"}>
                Cancel
              </Button>
              <Button type="submit" loading={working === "save"}>
                {editing ? "Save changes" : "Add sender"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !working && setDeleteTarget(open ? deleteTarget : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove this sender account?</DialogTitle>
            <DialogDescription>
              {deleteTarget?.email} will be removed and its stored credentials deleted. Accounts referenced by existing campaigns cannot
              be removed; stop or keep those campaigns for your records instead.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={working === "delete"}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={removeAccount} loading={working === "delete"}>
              <Trash2 className="mr-1.5 h-4 w-4" /> Remove account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
