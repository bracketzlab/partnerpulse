import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  AtSign,
  CheckCircle2,
  Clock,
  Mail,
  MailCheck,
  MessageSquareReply,
  Send,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getCampaignDetail } from "@/lib/campaigns/query";
import { isAppError } from "@/lib/errors";
import { emailStyleLabel } from "@/lib/constants";
import { formatDateTime, formatNumber, formatRelative } from "@/lib/format";
import { PageHeader } from "@/components/layout/page-header";
import { CampaignStatusBadge, ProviderBadge } from "@/components/status-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CampaignControls } from "./campaign-controls";
import { RecipientsPanel, type RecipientRow } from "./recipients-panel";

export const metadata: Metadata = { title: "Campaign" };
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export default async function CampaignDetailPage({ params }: RouteContext) {
  const session = await requireUser();
  const { id } = await params;

  let detail: Awaited<ReturnType<typeof getCampaignDetail>>;
  try {
    detail = await getCampaignDetail(session.user.organizationId, id);
  } catch (error) {
    if (isAppError(error) && error.status === 404) notFound();
    throw error;
  }

  const { campaign, stats, activity } = detail;
  const recipients: RecipientRow[] = campaign.recipients.map((recipient) => ({
    id: recipient.id,
    email: recipient.email,
    subject: recipient.subject,
    body: recipient.body,
    status: recipient.status,
    scheduledAt: recipient.scheduledAt?.toISOString() ?? null,
    lastAttemptAt: recipient.lastAttemptAt?.toISOString() ?? null,
    sentAt: recipient.sentAt?.toISOString() ?? null,
    deliveredAt: recipient.deliveredAt?.toISOString() ?? null,
    bouncedAt: recipient.bouncedAt?.toISOString() ?? null,
    repliedAt: recipient.repliedAt?.toISOString() ?? null,
    failureReason: recipient.failureReason,
    retryCount: recipient.retryCount,
    maxRetries: recipient.maxRetries,
    replySentiment: recipient.replySentiment,
    replyExcerpt: recipient.replyExcerpt,
    prospect: {
      id: recipient.prospect.id,
      companyName: recipient.prospect.companyName,
      contactName: recipient.prospect.contactName,
      status: recipient.prospect.status,
      industry: recipient.prospect.industry,
      country: recipient.prospect.country,
      priority: recipient.prospect.priority,
    },
    draft: recipient.emailDraft
      ? {
          id: recipient.emailDraft.id,
          version: recipient.emailDraft.version,
          style: recipient.emailDraft.style,
          status: recipient.emailDraft.status,
          isCurrent: recipient.emailDraft.isCurrent,
          confidenceScore: recipient.emailDraft.confidenceScore,
        }
      : null,
  }));

  const statCards = [
    { label: "Recipients", value: stats.total, hint: `${stats.cancelled + stats.skipped} cancelled or skipped`, icon: <AtSign className="h-4 w-4" />, tone: "text-navy-950" },
    { label: "Sent", value: stats.sent, hint: "Accepted by provider", icon: <Send className="h-4 w-4" />, tone: "text-emerald-700" },
    { label: "Delivered", value: stats.delivered, hint: "Confirmed delivery", icon: <MailCheck className="h-4 w-4" />, tone: "text-emerald-700" },
    { label: "Replied", value: stats.replied, hint: `${stats.positiveReplies} positive`, icon: <MessageSquareReply className="h-4 w-4" />, tone: "text-sky-700" },
    { label: "Bounced", value: stats.bounced, hint: "Hard bounces suppressed", icon: <XCircle className="h-4 w-4" />, tone: "text-amber-700" },
    { label: "Failed", value: stats.failed, hint: "Needs attention", icon: <AlertTriangle className="h-4 w-4" />, tone: stats.failed ? "text-rose-700" : "text-navy-950" },
    { label: "Queued", value: stats.pending + stats.sending, hint: "Waiting to send", icon: <Clock className="h-4 w-4" />, tone: "text-navy-950" },
    { label: "Unsubscribed", value: stats.unsubscribed, hint: "Suppressed automatically", icon: <ShieldCheck className="h-4 w-4" />, tone: "text-navy-950" },
  ];

  const sentPct = stats.total ? Math.round((stats.sent / stats.total) * 100) : 0;

  return (
    <div className="animate-fade-up">
      <div className="mb-4">
        <Link href="/campaigns" className="inline-flex items-center gap-1.5 text-xs font-medium text-sage-500 hover:text-emerald-700">
          <ArrowLeft className="h-3.5 w-3.5" /> All campaigns
        </Link>
      </div>

      <PageHeader
        eyebrow="Campaign"
        title={campaign.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <CampaignStatusBadge status={campaign.status} />
            <span>
              Created {formatDateTime(campaign.createdAt)}
              {campaign.createdBy?.name ? ` by ${campaign.createdBy.name}` : ""}
            </span>
          </span>
        }
        actions={
          <CampaignControls
            campaign={{
              id: campaign.id,
              name: campaign.name,
              status: campaign.status,
              lastError: campaign.lastError,
              startAt: campaign.startAt?.toISOString() ?? null,
              nextSendAt: campaign.nextSendAt?.toISOString() ?? null,
              accountStatus: campaign.emailAccount.status,
              accountEmail: campaign.emailAccount.email,
              pendingCount: stats.pending + stats.sending,
              scheduledAt: campaign.startAt?.toISOString() ?? null,
            }}
          />
        }
      />

      {campaign.lastError && campaign.status !== "PAUSED" ? (
        <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-amber-200/80 bg-amber-50/80 px-4 py-3 text-[13px] leading-relaxed text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            <strong>Last campaign notice:</strong> {campaign.lastError}
          </span>
        </div>
      ) : null}
      {campaign.emailAccount.status !== "CONNECTED" && ["DRAFT", "ACTIVE", "PAUSED", "SCHEDULED"].includes(campaign.status) ? (
        <div className="mb-5 flex flex-col gap-2 rounded-2xl border border-rose-200/80 bg-gradient-to-r from-rose-50/90 via-rose-50/60 to-white px-4 py-3 text-[13px] text-rose-800 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            Sender account {campaign.emailAccount.email} is not connected right now. Reconnect it before starting or resuming.
          </span>
          <Button asChild size="sm" variant="outline" className="shrink-0 border-rose-300 bg-white text-rose-800 hover:bg-rose-100">
            <Link href="/email-accounts">Email Accounts</Link>
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
        {statCards.map((item) => (
          <div key={item.label} className="rounded-2xl border border-sage-200/80 bg-gradient-to-b from-white to-sage-50/50 p-4 shadow-card">
            <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-sage-500">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100">
                {item.icon}
              </span>
              {item.label}
            </p>
            <p className={`mt-2.5 text-[26px] font-semibold leading-none tabular-nums tracking-[-0.03em] ${item.tone}`}>{formatNumber(item.value)}</p>
            <p className="mt-2 truncate text-[11px] text-sage-400">{item.hint}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 rounded-2xl border border-sage-200/80 bg-white p-4 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-sage-600">
          <span>
            <strong className="text-navy-900">{formatNumber(stats.sent)}</strong> of {formatNumber(stats.total)} recipients sent ·{" "}
            <strong className="text-emerald-700">{stats.delivered}</strong> delivered · <strong className="text-sky-700">{stats.replied}</strong> replied
          </span>
          <span>{sentPct}% sent</span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-sage-100">
          <div className="h-full rounded-full bg-gradient-to-r from-emerald-600 via-emerald-500 to-emerald-400 transition-all duration-500" style={{ width: `${Math.min(100, sentPct)}%` }} />
        </div>
        {stats.total > 0 ? (
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-sage-500">
            <span>Sending: {stats.sending}</span>
            <span>Queued: {stats.pending}</span>
            <span>Skipped: {stats.skipped}</span>
            <span>Cancelled: {stats.cancelled}</span>
            <span>Positive replies: {stats.positiveReplies}</span>
            <span>Opens are not tracked</span>
          </div>
        ) : null}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <RecipientsPanel
          campaignId={campaign.id}
          campaignStatus={campaign.status}
          recipients={recipients}
        />

        <div className="space-y-6">
          <Card className="overflow-hidden">
            <div aria-hidden className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-emerald-500 via-emerald-400 to-transparent" />
            <CardHeader>
              <CardTitle>Campaign setup</CardTitle>
              <CardDescription>Snapshot of the sender, schedule and limits.</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="divide-y divide-sage-100/80 text-sm">
                <div className="grid grid-cols-[130px_1fr] gap-2 py-2">
                  <dt className="text-sage-500">Sender</dt>
                  <dd className="min-w-0">
                    <span className="font-medium text-navy-900">{campaign.emailAccount.displayName}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-sage-500">
                      {campaign.emailAccount.email} <ProviderBadge provider={campaign.emailAccount.provider} />
                    </span>
                  </dd>
                </div>
                <div className="grid grid-cols-[130px_1fr] gap-2 py-2">
                  <dt className="text-sage-500">Limits</dt>
                  <dd className="text-navy-900">
                    {campaign.dailyLimit}/day · {campaign.hourlyLimit}/hour · {campaign.minIntervalSeconds}s min interval
                  </dd>
                </div>
                <div className="grid grid-cols-[130px_1fr] gap-2 py-2">
                  <dt className="text-sage-500">Start</dt>
                  <dd className="text-navy-900">
                    {campaign.status === "DRAFT"
                      ? "Not started — starts only when you click Start"
                      : campaign.startAt
                        ? formatDateTime(campaign.startAt)
                        : "—"}
                  </dd>
                </div>
                <div className="grid grid-cols-[130px_1fr] gap-2 py-2">
                  <dt className="text-sage-500">Next send</dt>
                  <dd className="text-navy-900">
                    {["ACTIVE", "SCHEDULED", "PAUSED"].includes(campaign.status) && campaign.nextSendAt
                      ? formatDateTime(campaign.nextSendAt)
                      : "—"}
                  </dd>
                </div>
                <div className="grid grid-cols-[130px_1fr] gap-2 py-2">
                  <dt className="text-sage-500">Last send</dt>
                  <dd className="text-navy-900">{campaign.lastSentAt ? formatDateTime(campaign.lastSentAt) : "—"}</dd>
                </div>
                <div className="grid grid-cols-[130px_1fr] gap-2 py-2">
                  <dt className="text-sage-500">Compliance</dt>
                  <dd className="break-words text-[13px] leading-relaxed text-sage-700">
                    {campaign.organization.senderCompanyName} · {campaign.organization.complianceAddress}
                    <span className="mt-1 block text-xs text-sage-500">
                      Every send is checked against the suppression list, includes a one-click unsubscribe link and your registered
                      postal address. Opens are never tracked.
                    </span>
                  </dd>
                </div>
                {campaign.description ? (
                  <div className="grid grid-cols-[130px_1fr] gap-2 py-2">
                    <dt className="text-sage-500">Description</dt>
                    <dd className="whitespace-pre-wrap text-[13px] leading-relaxed text-sage-700">{campaign.description}</dd>
                  </div>
                ) : null}
                {campaign.pausedAt ? (
                  <div className="grid grid-cols-[130px_1fr] gap-2 py-2">
                    <dt className="text-sage-500">Paused</dt>
                    <dd className="text-navy-900">{formatDateTime(campaign.pausedAt)}</dd>
                  </div>
                ) : null}
                {campaign.stoppedAt ? (
                  <div className="grid grid-cols-[130px_1fr] gap-2 py-2">
                    <dt className="text-sage-500">Stopped</dt>
                    <dd className="text-navy-900">{formatDateTime(campaign.stoppedAt)}</dd>
                  </div>
                ) : null}
                {campaign.completedAt ? (
                  <div className="grid grid-cols-[130px_1fr] gap-2 py-2">
                    <dt className="text-sage-500">Completed</dt>
                    <dd className="text-navy-900">{formatDateTime(campaign.completedAt)}</dd>
                  </div>
                ) : null}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Activity</CardTitle>
              <CardDescription>State changes and manual actions for this campaign.</CardDescription>
            </CardHeader>
            <CardContent>
              {activity.length === 0 ? (
                <p className="text-sm text-sage-500">No activity yet.</p>
              ) : (
                <ol className="relative space-y-4 border-l border-sage-200 pl-4">
                  {activity.map((item) => (
                    <li key={item.id} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full border-2 border-white bg-emerald-500 shadow-[0_0_0_3px_rgba(17,184,156,0.15)]" />
                      <p className="text-[13px] leading-snug text-navy-900">{item.description}</p>
                      <p className="mt-0.5 text-[11px] text-sage-400">
                        {item.user?.name ? `${item.user.name} · ` : ""}
                        {formatRelative(item.createdAt)}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>

          <div className="flex items-start gap-2 rounded-2xl border border-sage-300/80 bg-white/70 px-4 py-3 text-[12px] leading-relaxed text-sage-500">
            <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sage-400" />
            Recipient subjects and bodies are snapshotted when the campaign is created. If you edit or regenerate the source email
            later, queued recipients are cancelled and stay cancelled here for your records.
          </div>
        </div>
      </div>
    </div>
  );
}
