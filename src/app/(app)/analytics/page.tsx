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
  Workflow,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { getAnalytics } from "@/lib/analytics";
import { PageHeader } from "@/components/layout/page-header";
import { CampaignStatusBadge, ProviderBadge } from "@/components/status-badges";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { formatDateTime, formatNumber, formatPercent } from "@/lib/format";
import { ActivityChart } from "@/components/charts/activity-chart";
import { DonutChart } from "@/components/charts/donut-chart";
import { FunnelChart } from "@/components/charts/funnel-chart";
import { StatCard } from "@/components/charts/sparkline";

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

function RateBar({
  label,
  value,
  percent,
  gradient,
}: {
  label: string;
  value: string;
  percent: number;
  gradient: string;
}) {
  const width = Math.max(0, Math.min(100, percent));
  return (
    <div>
      <div className="flex items-center justify-between text-[11.5px]">
        <span className="font-medium text-navy-900">{label}</span>
        <span className="tabular-nums text-sage-500">
          {value} <span className="ml-1 font-semibold text-navy-950">{percent.toFixed(1)}%</span>
        </span>
      </div>
      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-sage-100/80">
        <div
          className={`h-full rounded-full bg-gradient-to-r ${gradient}`}
          style={{ width: `${width}%` }}
        />
      </div>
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
  const days =
    rawDays === "" || rawDays === undefined
      ? params.days === undefined
        ? 30
        : null
      : parseDays(rawDays);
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
  const hasData = analytics.totals.prospects > 0 || campaigns.total > 0;
  const selectedCampaignName =
    campaignOptions.find((campaign) => campaign.id === campaignId)?.name ?? null;

  const trendSent = trend.reduce((sum, point) => sum + point.sent, 0);
  const trendReplied = trend.reduce((sum, point) => sum + point.replied, 0);
  const trendReplyRate =
    trendSent > 0 ? Math.round((trendReplied / trendSent) * 1000) / 10 : 0;

  const replySegments = [
    { label: "Positive", value: engagement.positiveReplies, color: "#10b981" },
    { label: "Neutral", value: engagement.neutralReplies, color: "#0ea5e9" },
    { label: "Negative", value: engagement.negativeReplies, color: "#f43f5e" },
  ];

  const funnelStages = [
    {
      label: "Imported",
      value: funnel.imported,
      gradient: "bg-gradient-to-r from-sage-400 to-sage-300",
      chip: "bg-sage-100 text-sage-700",
    },
    {
      label: "Researched",
      value: funnel.researched,
      gradient: "bg-gradient-to-r from-emerald-600 to-emerald-400",
      chip: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Draft generated",
      value: funnel.generated,
      gradient: "bg-gradient-to-r from-emerald-600 to-emerald-400",
      chip: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Approved",
      value: funnel.approved,
      gradient: "bg-gradient-to-r from-emerald-500 to-teal-400",
      chip: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Sent",
      value: funnel.sent,
      gradient: "bg-gradient-to-r from-emerald-600 to-emerald-400",
      chip: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Delivered",
      value: funnel.delivered,
      gradient: "bg-gradient-to-r from-emerald-500 to-teal-400",
      chip: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Replied",
      value: funnel.replied,
      gradient: "bg-gradient-to-r from-amber-500 to-amber-300",
      chip: "bg-amber-50 text-amber-700",
    },
  ];

  return (
    <div className="animate-fade-up space-y-6">
      <PageHeader
        eyebrow="Measurement"
        title="Analytics"
        description="Imported, researched, generated, approved, sent, delivered, bounced and replied — measured from stored records, never estimated. Opens are not tracked."
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sage-200/80 bg-white/80 px-3 py-1.5 text-[11px] font-medium text-sage-600 shadow-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Updated {formatDateTime(analytics.generatedAt)}
          </span>
        }
      />

      <form
        method="get"
        className="surface-panel flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-end lg:justify-between"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="space-y-1.5">
            <label
              htmlFor="analytics-days"
              className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-sage-500"
            >
              Date range
            </label>
            <Select
              id="analytics-days"
              name="days"
              defaultValue={RANGE_OPTIONS.some((option) => option.value === daysParam) ? daysParam : "30"}
              className="min-w-[164px]"
            >
              {RANGE_OPTIONS.map((option) => (
                <option key={option.label} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="analytics-campaign"
              className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-sage-500"
            >
              Campaign
            </label>
            <Select
              id="analytics-campaign"
              name="campaignId"
              defaultValue={
                campaignOptions.some((campaign) => campaign.id === campaignId)
                  ? (campaignId ?? "")
                  : ""
              }
              className="min-w-[220px]"
            >
              <option value="">All campaigns</option>
              {campaignOptions.map((campaign) => (
                <option key={campaign.id} value={campaign.id}>
                  {campaign.name}
                </option>
              ))}
            </Select>
          </div>
          <Button type="submit" size="sm" className="h-10">
            Apply filters
          </Button>
          {campaignId ? (
            <Button asChild variant="ghost" size="sm" className="h-10">
              <Link href={`/analytics?days=${encodeURIComponent(daysParam)}`}>Clear campaign</Link>
            </Button>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-sage-500">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sage-200/70 bg-sage-50/70 px-2.5 py-1 font-medium text-sage-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {filter.days ? `Rolling last ${filter.days} days` : "All time"}
          </span>
          {selectedCampaignName ? (
            <span className="inline-flex max-w-[240px] items-center gap-1.5 truncate rounded-full border border-emerald-200/70 bg-emerald-50/70 px-2.5 py-1 font-medium text-emerald-800">
              {selectedCampaignName}
            </span>
          ) : null}
        </div>
      </form>

      {!hasData ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-sage-300/80 bg-white/80 px-6 py-16 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-50 to-sage-100 text-emerald-700 ring-1 ring-emerald-200/70">
            <BarChart3 className="h-6 w-6" />
          </span>
          <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-navy-950">No analytics yet</h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-sage-600">
            Analytics populate as you import prospects, run research, approve emails and send campaigns. Every figure is
            calculated from stored records.
          </p>
          <Button asChild size="sm" className="mt-4">
            <Link href="/import">Import prospects</Link>
          </Button>
        </div>
      ) : (
        <>
          {/* KPI row */}
          <section aria-label="Outbound overview" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard
              label="Prospects"
              value={formatNumber(analytics.totals.prospects)}
              hint={`${formatNumber(analytics.totals.imported)} imported from files`}
              icon={<Users className="h-5 w-5" />}
              tone="emerald"
            />
            <StatCard
              label="Sent"
              value={formatNumber(engagement.sent)}
              hint={`${formatNumber(engagement.queued)} queued · ${formatNumber(engagement.failed)} failed`}
              icon={<Send className="h-5 w-5" />}
              tone="sky"
              sparkline={trend.map((point) => point.sent)}
              sparkTone="emerald"
            />
            <StatCard
              label="Delivered"
              value={formatNumber(engagement.delivered)}
              hint={`${formatPercent(engagement.deliveryRate)} delivery rate of sent`}
              icon={<MailCheck className="h-5 w-5" />}
              tone="emerald"
            />
            <StatCard
              label="Replied"
              value={formatNumber(engagement.replied)}
              hint={`${formatPercent(engagement.replyRate)} reply rate · ${formatNumber(engagement.positiveReplies)} positive`}
              icon={<MessageSquareReply className="h-5 w-5" />}
              tone="amber"
              sparkline={trend.map((point) => point.replied)}
              sparkTone="amber"
            />
            <StatCard
              label="Bounced"
              value={formatNumber(engagement.bounced)}
              hint={`${formatPercent(engagement.bounceRate)} bounce rate · ${formatNumber(engagement.complaints)} complaints`}
              icon={<AlertTriangle className="h-5 w-5" />}
              tone={engagement.bounced > 0 ? "rose" : "sage"}
            />
          </section>

          {/* Activity + sentiment */}
          <div className="grid gap-5 lg:grid-cols-12">
            <Card className="overflow-hidden lg:col-span-8">
              <div
                aria-hidden
                className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-emerald-400/[0.07] blur-3xl"
              />
              <CardHeader className="flex flex-col gap-3 p-5 pb-3 sm:flex-row sm:items-start sm:justify-between sm:p-6 sm:pb-3">
                <div className="flex items-center gap-3">
                  <span className="icon-tile h-9 w-9 rounded-xl">
                    <TrendingUp className="h-4 w-4" />
                  </span>
                  <div>
                    <CardTitle className="text-base">Outbound activity</CardTitle>
                    <CardDescription>Emails sent and replies recorded per day · last 14 days</CardDescription>
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-sage-200/70 bg-sage-50/70 px-2.5 py-1 text-[10.5px] font-medium text-sage-600">
                  Opens not tracked
                </span>
              </CardHeader>
              <CardContent className="p-5 pt-0 sm:p-6 sm:pt-0">
                <ActivityChart data={trend} height={280} />
                <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-sage-100 pt-4">
                  <div>
                    <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-sage-500">Sent · 14d</dt>
                    <dd className="mt-1 text-lg font-semibold tabular-nums tracking-[-0.02em] text-navy-950">
                      {formatNumber(trendSent)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-sage-500">
                      Replies · 14d
                    </dt>
                    <dd className="mt-1 text-lg font-semibold tabular-nums tracking-[-0.02em] text-navy-950">
                      {formatNumber(trendReplied)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-sage-500">
                      Reply rate · 14d
                    </dt>
                    <dd className="mt-1 text-lg font-semibold tabular-nums tracking-[-0.02em] text-navy-950">
                      {formatPercent(trendReplyRate)}
                    </dd>
                  </div>
                </dl>
              </CardContent>
            </Card>

            <div className="space-y-5 lg:col-span-4">
              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-3 p-5 pb-3 sm:p-5 sm:pb-3">
                  <div className="flex items-center gap-3">
                    <span className="icon-tile h-9 w-9 rounded-xl bg-amber-50/80 text-amber-600 ring-amber-200/60">
                      <MessageSquareReply className="h-4 w-4" />
                    </span>
                    <div>
                      <CardTitle className="text-base">Reply sentiment</CardTitle>
                      <CardDescription>Positive, neutral and negative replies</CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="p-5 pt-0 sm:p-5 sm:pt-0">
                  <DonutChart
                    segments={replySegments}
                    centerValue={formatPercent(engagement.replyRate)}
                    centerLabel="Reply rate"
                    emptyLabel="No data"
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-3 p-5 pb-3 sm:p-5 sm:pb-3">
                  <CardTitle className="text-base">Delivery health</CardTitle>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-sage-200/70 bg-sage-50/70 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-sage-600">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Live
                  </span>
                </CardHeader>
                <CardContent className="space-y-4 p-5 pt-0 sm:p-5 sm:pt-0">
                  <RateBar
                    label="Delivered"
                    value={formatNumber(engagement.delivered)}
                    percent={engagement.deliveryRate}
                    gradient="from-emerald-600 to-emerald-400"
                  />
                  <RateBar
                    label="Bounced"
                    value={formatNumber(engagement.bounced)}
                    percent={engagement.bounceRate}
                    gradient="from-amber-500 to-amber-300"
                  />
                  <RateBar
                    label="Unsubscribed"
                    value={formatNumber(engagement.unsubscribed)}
                    percent={engagement.unsubscribeRate}
                    gradient="from-rose-500 to-rose-300"
                  />
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Funnel + research */}
          <div className="grid gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-5">
              <CardHeader className="flex flex-row items-start gap-3 p-5 pb-4 sm:p-6 sm:pb-4">
                <span className="icon-tile h-9 w-9 rounded-xl">
                  <Workflow className="h-4 w-4" />
                </span>
                <div>
                  <CardTitle className="text-base">Pipeline funnel</CardTitle>
                  <CardDescription>
                    Distinct prospects at each stage for the selected range
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="p-5 pt-0 sm:p-6 sm:pt-0">
                <FunnelChart stages={funnelStages} />
                <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-sage-100 pt-4">
                  {[
                    { label: "Positive replies", value: funnel.positiveReplies, tone: "text-emerald-700" },
                    { label: "Bounced", value: funnel.bounced, tone: "text-amber-700" },
                    { label: "Unsubscribed", value: funnel.unsubscribed, tone: "text-navy-950" },
                    { label: "Suppressed", value: engagement.suppressed, tone: "text-navy-950" },
                  ].map((item) => (
                    <div key={item.label} className="rounded-xl border border-sage-200/60 bg-sage-50/50 px-3 py-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-sage-500">
                        {item.label}
                      </p>
                      <p className={`mt-1 text-lg font-semibold tabular-nums tracking-[-0.02em] ${item.tone}`}>
                        {formatNumber(item.value)}
                      </p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-7">
              <CardHeader className="flex flex-row items-start gap-3 p-5 pb-4 sm:p-6 sm:pb-4">
                <span className="icon-tile h-9 w-9 rounded-xl">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div>
                  <CardTitle className="text-base">Research &amp; drafts</CardTitle>
                  <CardDescription>Evidence-backed research and review outcomes for the selected range</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="p-5 pt-0 sm:p-6 sm:pt-0">
                <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {[
                    {
                      label: "Researched",
                      value: research.researchedProspects,
                      hint: `${formatNumber(research.runs)} research runs`,
                      tone: "text-navy-950",
                    },
                    {
                      label: "Drafted",
                      value: drafts.generatedProspects,
                      hint: `${formatNumber(drafts.totalGenerated)} draft versions`,
                      tone: "text-navy-950",
                    },
                    {
                      label: "Approved",
                      value: drafts.approvedCurrent,
                      hint: "current, pending send",
                      tone: "text-emerald-700",
                    },
                    {
                      label: "Approved ever",
                      value: drafts.approvedEver,
                      hint: `${formatPercent(drafts.approvalRate)} of drafts`,
                      tone: "text-navy-950",
                    },
                    {
                      label: "Rejected",
                      value: drafts.rejectedCurrent,
                      hint: "current drafts",
                      tone: "text-navy-950",
                    },
                    {
                      label: "Unsubscribed",
                      value: engagement.unsubscribed,
                      hint: `${formatPercent(engagement.unsubscribeRate)} of sent`,
                      tone: "text-navy-950",
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-sage-200/70 bg-gradient-to-b from-sage-50/70 to-white p-3.5 transition-colors hover:border-emerald-200/80"
                    >
                      <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-sage-500">
                        {item.label}
                      </dt>
                      <dd className={`mt-1.5 text-[23px] font-semibold leading-none tabular-nums tracking-[-0.03em] ${item.tone}`}>
                        {formatNumber(item.value)}
                      </dd>
                      <dd className="mt-1.5 text-[10.5px] text-sage-400">{item.hint}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-sage-100 pt-4 text-[11px] text-sage-500">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-50 px-2.5 py-1 ring-1 ring-inset ring-sage-200/70">
                    <Sparkles className="h-3 w-3 text-emerald-600" /> Approval gate: human review required
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-50 px-2.5 py-1 ring-1 ring-inset ring-sage-200/70">
                    <FileText className="h-3 w-3 text-emerald-600" /> Draft versions are versioned &amp; snapshotted
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Tracking notes */}
          <Card>
            <CardHeader className="flex flex-row items-start gap-3 p-5 pb-4 sm:p-6 sm:pb-4">
              <span className="icon-tile h-9 w-9 rounded-xl bg-sage-50 text-sage-600 ring-sage-200/70">
                <EyeOff className="h-4 w-4" />
              </span>
              <div>
                <CardTitle className="text-base">What is and isn&apos;t tracked</CardTitle>
                <CardDescription>Transparent measurement boundaries — no inflated open-rate claims</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="p-5 pt-0 sm:p-6 sm:pt-0">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex gap-2.5 rounded-xl border border-sage-200/60 bg-sage-50/40 p-3.5 text-[12px] leading-relaxed text-sage-600">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    <strong className="font-semibold text-navy-900">Opens:</strong> {trackingNotes.opens}
                  </span>
                </div>
                <div className="flex gap-2.5 rounded-xl border border-sage-200/60 bg-sage-50/40 p-3.5 text-[12px] leading-relaxed text-sage-600">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    <strong className="font-semibold text-navy-900">Gmail:</strong> {trackingNotes.gmailDelivery}
                  </span>
                </div>
                <div className="flex gap-2.5 rounded-xl border border-sage-200/60 bg-sage-50/40 p-3.5 text-[12px] leading-relaxed text-sage-600">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    <strong className="font-semibold text-navy-900">Resend:</strong> {trackingNotes.resendDelivery}
                  </span>
                </div>
                <div className="flex gap-2.5 rounded-xl border border-amber-200/60 bg-amber-50/40 p-3.5 text-[12px] leading-relaxed text-sage-600">
                  <MessageSquareReply className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    <strong className="font-semibold text-navy-900">Replies:</strong> detected from Gmail reply threads
                    or Resend webhooks and can be logged manually from a campaign recipient. Positive reply rate is
                    shown beside total replies.
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Campaign performance */}
          <Card className="overflow-hidden">
            <CardHeader className="flex flex-col gap-2 p-5 pb-4 sm:flex-row sm:items-start sm:justify-between sm:p-6 sm:pb-4">
              <div className="flex items-center gap-3">
                <span className="icon-tile h-9 w-9 rounded-xl">
                  <BarChart3 className="h-4 w-4" />
                </span>
                <div>
                  <CardTitle className="text-base">Campaign performance</CardTitle>
                  <CardDescription>
                    Per-campaign totals across all time, including bounce, delivery, reply and positive reply rates.
                    Rows reflect the campaign filter above.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-5 pt-0 sm:p-6 sm:pt-0">
              {campaigns.performance.length === 0 ? (
                <p className="rounded-xl border border-dashed border-sage-200 bg-sage-50/40 p-6 text-center text-sm text-sage-500">
                  No campaigns to show. Create a campaign from approved emails to start measuring performance.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-sage-200/80 scrollbar-thin">
                  <table className="w-full min-w-[920px] text-left text-sm">
                    <thead className="bg-sage-50/80 text-[10px] uppercase tracking-[0.12em] text-sage-500">
                      <tr>
                        <th className="px-3.5 py-3 font-semibold">Campaign</th>
                        <th className="px-3.5 py-3 font-semibold">Sender</th>
                        <th className="px-3.5 py-3 text-right font-semibold">Total</th>
                        <th className="px-3.5 py-3 text-right font-semibold">Sent</th>
                        <th className="px-3.5 py-3 text-right font-semibold">Delivered</th>
                        <th className="px-3.5 py-3 text-right font-semibold">Bounced</th>
                        <th className="px-3.5 py-3 text-right font-semibold">Replied</th>
                        <th className="px-3.5 py-3 text-right font-semibold">Positive</th>
                        <th className="px-3.5 py-3 text-right font-semibold">Failed</th>
                        <th className="px-3.5 py-3 text-right font-semibold">Unsub</th>
                        <th className="px-3.5 py-3 text-right font-semibold">Reply rate</th>
                        <th className="px-3.5 py-3 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sage-100">
                      {campaigns.performance.map((row) => (
                        <tr key={row.id} className="transition-colors hover:bg-sage-50/60">
                          <td className="px-3.5 py-3">
                            <Link
                              href={`/campaigns/${row.id}`}
                              className="inline-flex items-center gap-1 font-semibold text-navy-950 hover:text-emerald-700 hover:underline"
                            >
                              {row.name} <ArrowUpRight className="h-3 w-3" />
                            </Link>
                            <p className="mt-0.5 text-[10px] text-sage-400">
                              Created {formatDateTime(row.createdAt)}
                              {row.lastSentAt ? ` · last send ${formatDateTime(row.lastSentAt)}` : ""}
                            </p>
                          </td>
                          <td className="px-3.5 py-3">
                            {row.account ? (
                              <span className="flex flex-wrap items-center gap-1.5 text-xs text-sage-600">
                                <span className="truncate">{row.account.displayName}</span>
                                <ProviderBadge provider={row.account.provider} />
                              </span>
                            ) : (
                              <span className="text-xs text-sage-400">—</span>
                            )}
                          </td>
                          <td className="px-3.5 py-3 text-right tabular-nums">{formatNumber(row.total)}</td>
                          <td className="px-3.5 py-3 text-right tabular-nums text-emerald-700">
                            {formatNumber(row.sent)}
                          </td>
                          <td className="px-3.5 py-3 text-right tabular-nums">{formatNumber(row.delivered)}</td>
                          <td className="px-3.5 py-3 text-right tabular-nums text-amber-700">
                            {formatNumber(row.bounced)}
                          </td>
                          <td className="px-3.5 py-3 text-right tabular-nums text-amber-700">
                            {formatNumber(row.replied)}
                          </td>
                          <td className="px-3.5 py-3 text-right tabular-nums text-emerald-700">
                            {formatNumber(row.positiveReplies)}
                          </td>
                          <td
                            className={`px-3.5 py-3 text-right tabular-nums ${
                              row.failed > 0 ? "font-medium text-rose-700" : ""
                            }`}
                          >
                            {formatNumber(row.failed)}
                          </td>
                          <td className="px-3.5 py-3 text-right tabular-nums">{formatNumber(row.unsubscribed)}</td>
                          <td className="px-3.5 py-3 text-right">
                            <div className="flex flex-col items-end gap-1">
                              <span className="tabular-nums font-medium text-navy-950">
                                {formatPercent(row.replyRate)}
                              </span>
                              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-sage-100">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300"
                                  style={{ width: `${Math.min(100, row.replyRate)}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="px-3.5 py-3">
                            <CampaignStatusBadge status={row.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-sage-500">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-50 px-2.5 py-1 ring-1 ring-inset ring-sage-200/70">
                  Active campaigns:{" "}
                  <strong className="font-semibold text-navy-900">
                    {campaigns.active} of {campaigns.total}
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-50 px-2.5 py-1 ring-1 ring-inset ring-sage-200/70">
                  Queued emails: <strong className="font-semibold text-navy-900">{engagement.queued}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-50 px-2.5 py-1 ring-1 ring-inset ring-sage-200/70">
                  Opens: <strong className="font-semibold text-navy-900">not tracked</strong>
                </span>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
