import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  EyeOff,
  FileText,
  MailCheck,
  MessageSquareReply,
  Send,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { getAnalytics } from "@/lib/analytics";
import { PageHeader } from "@/components/layout/page-header";
import { CampaignStatusBadge, ProviderBadge } from "@/components/status-badges";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatNumber, formatPercent } from "@/lib/format";

export const metadata: Metadata = { title: "Analytics" };
export const dynamic = "force-dynamic";

const RANGE_OPTIONS = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
  { value: "365", label: "Last 12 months" },
  { value: "", label: "All time" },
];

function parseDays(raw: string | undefined): number | null {
  if (!raw) return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.min(365, Math.floor(value));
}

function shortDay(date: string) {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function TrendChart({ data }: { data: Array<{ date: string; sent: number; replied: number }> }) {
  const width = 760;
  const height = 230;
  const padding = { top: 18, right: 16, bottom: 34, left: 36 };
  const innerW = width - padding.left - padding.right;
  const innerH = height - padding.top - padding.bottom;
  const maxValue = Math.max(1, ...data.map((point) => Math.max(point.sent, point.replied)));
  const tick = Math.max(1, Math.ceil(maxValue / 4));
  const yMax = tick * 4;
  const slot = innerW / Math.max(1, data.length);
  const barWidth = Math.max(3, Math.min(14, slot * 0.34));
  const yFor = (value: number) => padding.top + innerH - (value / yMax) * innerH;

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Outbound emails sent and replies over the last 14 days" className="h-auto w-full min-w-[560px]">
        {[0, 1, 2, 3, 4].map((index) => {
          const value = tick * index;
          const y = yFor(value);
          return (
            <g key={index}>
              <line x1={padding.left} x2={width - padding.right} y1={y} y2={y} stroke="#e2e8f0" strokeWidth="1" strokeDasharray={index === 0 ? undefined : "3 4"} />
              <text x={padding.left - 8} y={y + 3.5} textAnchor="end" className="fill-slate-400 text-[10px]">
                {value}
              </text>
            </g>
          );
        })}
        {data.map((point, index) => {
          const center = padding.left + slot * index + slot / 2;
          const sentHeight = Math.max(point.sent > 0 ? 2 : 0, (point.sent / yMax) * innerH);
          const repliedHeight = Math.max(point.replied > 0 ? 2 : 0, (point.replied / yMax) * innerH);
          const showLabel = index === 0 || index === data.length - 1 || index % 3 === 0;
          return (
            <g key={point.date}>
              {point.sent > 0 ? (
                <rect x={center - barWidth - 1.5} y={yFor(point.sent)} width={barWidth} height={sentHeight} rx={2.5} fill="#10b981">
                  <title>{`${shortDay(point.date)}: ${point.sent} sent`}</title>
                </rect>
              ) : null}
              {point.replied > 0 ? (
                <rect x={center + 1.5} y={yFor(point.replied)} width={barWidth} height={repliedHeight} rx={2.5} fill="#f59e0b">
                  <title>{`${shortDay(point.date)}: ${point.replied} replied`}</title>
                </rect>
              ) : null}
              {showLabel ? (
                <text x={center} y={height - 10} textAnchor="middle" className="fill-slate-400 text-[10px]">
                  {shortDay(point.date)}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function MetricCard({
  label,
  value,
  hint,
  icon,
  tone = "text-navy-950",
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: React.ReactNode;
  tone?: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-gradient-to-b from-white to-slate-50/50 p-4 shadow-card">
      <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
        {icon}
        {label}
      </p>
      <p className={`mt-2 text-[26px] font-semibold leading-none tabular-nums tracking-[-0.03em] ${tone}`}>{value}</p>
      {hint ? <p className="mt-2 text-[11px] leading-snug text-slate-400">{hint}</p> : null}
    </div>
  );
}

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireUser();
  const organizationId = session.user.organizationId;
  const params = await searchParams;
  const read = (key: string) => {
    const value = params[key];
    return Array.isArray(value) ? value[0] : value;
  };
  const rawDays = read("days");
  const days = rawDays === "" || rawDays === undefined ? (params.days === undefined ? 30 : null) : parseDays(rawDays);
  const daysParam = rawDays === undefined ? "30" : rawDays;
  const campaignIdRaw = read("campaignId") || "";
  const campaignId = campaignIdRaw || null;

  const [analytics, campaignOptions] = await Promise.all([
    getAnalytics(organizationId, { days, campaignId }),
    prisma.campaign.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true },
    }),
  ]);

  const { funnel, engagement, drafts, research, campaigns, trend, trackingNotes, filter } = analytics;
  const hasOutbound = funnel.sent > 0;
  const hasData = analytics.totals.prospects > 0 || campaigns.total > 0;

  return (
    <div className="animate-fade-up space-y-6">
      <PageHeader
        eyebrow="Measurement"
        title="Analytics"
        description="Imported, researched, generated, approved, sent, delivered, bounced and replied — measured from stored records, never estimated. Opens are not tracked."
      />

      <form method="get" className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <label htmlFor="analytics-days" className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              Date range
            </label>
            <select
              id="analytics-days"
              name="days"
              defaultValue={RANGE_OPTIONS.some((option) => option.value === daysParam) ? daysParam : "30"}
              className="h-10 min-w-[160px] rounded-xl border border-slate-200 bg-white px-3 text-sm text-navy-950 shadow-[inset_0_1px_2px_rgba(10,22,38,0.03)] transition focus-visible:border-teal-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-500/10"
            >
              {RANGE_OPTIONS.map((option) => (
                <option key={option.label} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="analytics-campaign" className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              Campaign
            </label>
            <select
              id="analytics-campaign"
              name="campaignId"
              defaultValue={campaignOptions.some((campaign) => campaign.id === campaignId) ? (campaignId ?? "") : ""}
              className="h-10 min-w-[220px] rounded-xl border border-slate-200 bg-white px-3 text-sm text-navy-950 shadow-[inset_0_1px_2px_rgba(10,22,38,0.03)] transition focus-visible:border-teal-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-500/10"
            >
              <option value="">All campaigns</option>
              {campaignOptions.map((campaign) => (
                <option key={campaign.id} value={campaign.id}>
                  {campaign.name}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" size="sm" className="h-10">
            Apply filters
          </Button>
          {campaignId ? (
            <Button asChild variant="ghost" size="sm" className="h-9">
              <Link href={`/analytics?days=${encodeURIComponent(daysParam)}`}>Clear campaign</Link>
            </Button>
          ) : null}
        </div>
        <p className="text-[11px] text-slate-400">
          {filter.days ? `Rolling last ${filter.days} days` : "All time"} · generated {formatDateTime(analytics.generatedAt)}
        </p>
      </form>

      {!hasData ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300/80 bg-white/70 px-6 py-16 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-50 to-emerald-100/70 text-emerald-700 ring-1 ring-emerald-200/60">
            <BarChart3 className="h-6 w-6" />
          </span>
          <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-navy-950">No analytics yet</h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">
            Analytics populate as you import prospects, run research, approve emails and send campaigns. Every figure is calculated from
            stored records.
          </p>
          <Button asChild size="sm" className="mt-4">
            <Link href="/import">Import prospects</Link>
          </Button>
        </div>
      ) : (
        <>
          <section aria-label="Outbound overview" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <MetricCard
              label="Prospects"
              value={formatNumber(analytics.totals.prospects)}
              hint={`${formatNumber(analytics.totals.imported)} imported from files`}
              icon={<Users className="h-3.5 w-3.5 text-slate-400" />}
            />
            <MetricCard
              label="Sent"
              value={formatNumber(engagement.sent)}
              hint={`${formatNumber(engagement.queued)} queued · ${formatNumber(engagement.failed)} failed`}
              icon={<Send className="h-3.5 w-3.5 text-emerald-600" />}
              tone="text-emerald-700"
            />
            <MetricCard
              label="Delivered"
              value={formatNumber(engagement.delivered)}
              hint={`${formatPercent(engagement.deliveryRate)} delivery rate of sent`}
              icon={<MailCheck className="h-3.5 w-3.5 text-emerald-600" />}
              tone="text-emerald-700"
            />
            <MetricCard
              label="Replied"
              value={formatNumber(engagement.replied)}
              hint={`${formatPercent(engagement.replyRate)} reply rate · ${formatNumber(engagement.positiveReplies)} positive`}
              icon={<MessageSquareReply className="h-3.5 w-3.5 text-amber-600" />}
              tone="text-amber-700"
            />
            <MetricCard
              label="Bounced"
              value={formatNumber(engagement.bounced)}
              hint={`${formatPercent(engagement.bounceRate)} bounce rate · ${formatNumber(engagement.complaints)} complaints`}
              icon={<AlertTriangle className="h-3.5 w-3.5 text-amber-600" />}
              tone={engagement.bounced > 0 ? "text-amber-700" : "text-navy-950"}
            />
          </section>

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <Card className="overflow-hidden">
              <div
                aria-hidden
                className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-emerald-400/[0.07] blur-2xl"
              />
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <TrendingUp className="h-4 w-4 text-emerald-700" /> Pipeline funnel
                </CardTitle>
                <CardDescription>
                  Distinct prospects at each stage for the selected range. Sent and later stages count individual campaign emails.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ol className="space-y-2.5">
                  {[
                    { label: "Imported", value: funnel.imported, tone: "bg-slate-400" },
                    { label: "Researched", value: funnel.researched, tone: "bg-emerald-600" },
                    { label: "Generated draft", value: funnel.generated, tone: "bg-emerald-500" },
                    { label: "Approved current email", value: funnel.approved, tone: "bg-emerald-500" },
                    { label: "Sent", value: funnel.sent, tone: "bg-emerald-600" },
                    { label: "Delivered", value: funnel.delivered, tone: "bg-emerald-500" },
                    { label: "Replied", value: funnel.replied, tone: "bg-amber-500" },
                  ].map((stage) => {
                    const max = Math.max(1, funnel.imported, funnel.researched, funnel.generated, funnel.approved, funnel.sent);
                    const width = stage.value > 0 ? Math.max(4, Math.round((stage.value / max) * 100)) : 0;
                    return (
                      <li key={stage.label}>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-navy-900">{stage.label}</span>
                          <span className="tabular-nums text-slate-500">{formatNumber(stage.value)}</span>
                        </div>
                        <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div className={`h-full rounded-full ${stage.tone}`} style={{ width: `${width}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ol>
                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3.5 text-[11px] text-slate-500 sm:grid-cols-4">
                  <p className="rounded-xl bg-slate-50/70 p-2.5">
                    <strong className="block text-base font-semibold tracking-tight text-navy-950">{formatNumber(funnel.positiveReplies)}</strong> positive replies
                  </p>
                  <p className="rounded-xl bg-slate-50/70 p-2.5">
                    <strong className="block text-base font-semibold tracking-tight text-navy-950">{formatNumber(funnel.bounced)}</strong> bounced
                  </p>
                  <p className="rounded-xl bg-slate-50/70 p-2.5">
                    <strong className="block text-base font-semibold tracking-tight text-navy-950">{formatNumber(funnel.unsubscribed)}</strong> unsubscribed
                  </p>
                  <p className="rounded-xl bg-slate-50/70 p-2.5">
                    <strong className="block text-base font-semibold tracking-tight text-navy-950">{formatNumber(engagement.suppressed)}</strong> suppressed addresses
                  </p>
                </div>
              </CardContent>
            </Card>

            <div className="space-y-5">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Sparkles className="h-4 w-4 text-emerald-700" /> Research &amp; drafts
                  </CardTitle>
                  <CardDescription>Evidence-backed research and review outcomes for the selected range.</CardDescription>
                </CardHeader>
                <CardContent>
                  <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                    <div className="rounded-xl border border-slate-200/60 bg-gradient-to-b from-slate-50/90 to-white p-3">
                      <dt className="text-[11px] uppercase tracking-wide text-slate-500">Researched</dt>
                      <dd className="mt-1 text-xl font-semibold tabular-nums text-navy-950">{formatNumber(research.researchedProspects)}</dd>
                      <dd className="text-[11px] text-slate-400">{formatNumber(research.runs)} runs</dd>
                    </div>
                    <div className="rounded-xl border border-slate-200/60 bg-gradient-to-b from-slate-50/90 to-white p-3">
                      <dt className="text-[11px] uppercase tracking-wide text-slate-500">Drafted</dt>
                      <dd className="mt-1 text-xl font-semibold tabular-nums text-navy-950">{formatNumber(drafts.generatedProspects)}</dd>
                      <dd className="text-[11px] text-slate-400">{formatNumber(drafts.totalGenerated)} draft versions</dd>
                    </div>
                    <div className="rounded-xl border border-slate-200/60 bg-gradient-to-b from-slate-50/90 to-white p-3">
                      <dt className="text-[11px] uppercase tracking-wide text-slate-500">Approved</dt>
                      <dd className="mt-1 text-xl font-semibold tabular-nums text-emerald-700">{formatNumber(drafts.approvedCurrent)}</dd>
                      <dd className="text-[11px] text-slate-400">current, pending send</dd>
                    </div>
                    <div className="rounded-xl border border-slate-200/60 bg-gradient-to-b from-slate-50/90 to-white p-3">
                      <dt className="text-[11px] uppercase tracking-wide text-slate-500">Approved ever</dt>
                      <dd className="mt-1 text-xl font-semibold tabular-nums text-navy-950">{formatNumber(drafts.approvedEver)}</dd>
                      <dd className="text-[11px] text-slate-400">{formatPercent(drafts.approvalRate)} of drafts</dd>
                    </div>
                    <div className="rounded-xl border border-slate-200/60 bg-gradient-to-b from-slate-50/90 to-white p-3">
                      <dt className="text-[11px] uppercase tracking-wide text-slate-500">Rejected</dt>
                      <dd className="mt-1 text-xl font-semibold tabular-nums text-navy-950">{formatNumber(drafts.rejectedCurrent)}</dd>
                      <dd className="text-[11px] text-slate-400">current drafts</dd>
                    </div>
                    <div className="rounded-xl border border-slate-200/60 bg-gradient-to-b from-slate-50/90 to-white p-3">
                      <dt className="text-[11px] uppercase tracking-wide text-slate-500">Unsubscribed</dt>
                      <dd className="mt-1 text-xl font-semibold tabular-nums text-navy-950">{formatNumber(engagement.unsubscribed)}</dd>
                      <dd className="text-[11px] text-slate-400">{formatPercent(engagement.unsubscribeRate)} of sent</dd>
                    </div>
                  </dl>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <EyeOff className="h-4 w-4 text-slate-500" /> What is and isn’t tracked
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-[12.5px] leading-relaxed text-slate-600">
                  <p className="flex gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span><strong className="text-navy-900">Opens:</strong> {trackingNotes.opens}</span>
                  </p>
                  <p className="flex gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span><strong className="text-navy-900">Gmail:</strong> {trackingNotes.gmailDelivery}</span>
                  </p>
                  <p className="flex gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span><strong className="text-navy-900">Resend:</strong> {trackingNotes.resendDelivery}</span>
                  </p>
                  <p className="flex gap-2">
                    <MessageSquareReply className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      <strong className="text-navy-900">Replies:</strong> detected from Gmail reply threads or Resend webhooks and can be
                      logged manually from a campaign recipient. Positive reply rate is shown beside total replies.
                    </span>
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <TrendingUp className="h-4 w-4 text-emerald-700" /> Outbound activity — last 14 days
              </CardTitle>
              <CardDescription>Emails sent and replies recorded per day. Opens are not tracked.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="mb-2 flex items-center gap-4 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 shadow-sm ring-1 ring-slate-200/70">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Sent
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 shadow-sm ring-1 ring-slate-200/70">
                  <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> Replies
                </span>
              </div>
              <TrendChart data={trend} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileText className="h-4 w-4 text-emerald-700" /> Campaign performance
              </CardTitle>
              <CardDescription>
                Per-campaign totals across all time, including bounce, delivery, reply and positive reply rates. Rows reflect the campaign
                filter above.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {campaigns.performance.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/40 p-6 text-center text-sm text-slate-500">
                  No campaigns to show. Create a campaign from approved emails to start measuring performance.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200/80">
                  <table className="w-full min-w-[920px] text-left text-sm">
                    <thead className="bg-slate-50/80 text-[10px] uppercase tracking-[0.12em] text-slate-500">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold">Campaign</th>
                        <th className="px-3 py-2.5 font-semibold">Sender</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Total</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Sent</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Delivered</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Bounced</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Replied</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Positive</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Failed</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Unsub</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Reply rate</th>
                        <th className="px-3 py-2.5 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {campaigns.performance.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2.5">
                            <Link href={`/campaigns/${row.id}`} className="inline-flex items-center gap-1 font-medium text-navy-950 hover:text-emerald-700 hover:underline">
                              {row.name} <ArrowUpRight className="h-3 w-3" />
                            </Link>
                            <p className="text-[10px] text-slate-400">Created {formatDateTime(row.createdAt)}{row.lastSentAt ? ` · last send ${formatDateTime(row.lastSentAt)}` : ""}</p>
                          </td>
                          <td className="px-3 py-2.5">
                            {row.account ? (
                              <span className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                                <span className="truncate">{row.account.displayName}</span>
                                <ProviderBadge provider={row.account.provider} />
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{formatNumber(row.total)}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700">{formatNumber(row.sent)}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{formatNumber(row.delivered)}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-amber-700">{formatNumber(row.bounced)}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-amber-700">{formatNumber(row.replied)}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700">{formatNumber(row.positiveReplies)}</td>
                          <td className={`px-3 py-2.5 text-right tabular-nums ${row.failed > 0 ? "font-medium text-rose-700" : ""}`}>{formatNumber(row.failed)}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{formatNumber(row.unsubscribed)}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{formatPercent(row.replyRate)}</td>
                          <td className="px-3 py-2.5">
                            <CampaignStatusBadge status={row.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] text-slate-500">
                <span>Active campaigns: <strong className="text-navy-900">{campaigns.active}</strong> of {campaigns.total}</span>
                <span>Queued emails: <strong className="text-navy-900">{engagement.queued}</strong></span>
                <span>Opens: <strong className="text-navy-900">not tracked</strong></span>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
