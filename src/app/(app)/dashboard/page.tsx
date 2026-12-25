import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckCircle2,
  FileText,
  ListChecks,
  MailCheck,
  MessageSquareReply,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  TrendingUp,
  Users,
  Workflow,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { getAnalytics } from "@/lib/analytics";
import { listCampaigns } from "@/lib/campaigns/query";
import { isComplianceAddressConfigured } from "@/lib/email/send";
import { ensureSmtpAccountForOrganization } from "@/lib/email/accounts";
import { formatNumber, formatPercent, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/separator";
import { CampaignStatusBadge, DraftStatusBadge } from "@/components/status-badges";
import { ActivityChart } from "@/components/charts/activity-chart";
import { DonutChart } from "@/components/charts/donut-chart";
import { FunnelChart } from "@/components/charts/funnel-chart";
import { StatCard } from "@/components/charts/sparkline";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

function shortDay(value: string) {
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export default async function DashboardPage() {
  const session = await requireUser();
  const organizationId = session.user.organizationId;
  await ensureSmtpAccountForOrganization(organizationId);

  const [analytics, campaigns, reviewQueue, senderAccountCount] = await Promise.all([
    getAnalytics(organizationId),
    listCampaigns(organizationId),
    prisma.emailDraft.findMany({
      where: { organizationId, isCurrent: true, status: "DRAFT" },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: {
        prospect: {
          select: { id: true, companyName: true, contactName: true, email: true, status: true, priority: true },
        },
      },
    }),
    prisma.emailAccount.count({ where: { organizationId } }),
  ]);

  const organization = session.user.organization;
  const complianceConfigured = isComplianceAddressConfigured(organization);
  const { engagement, funnel, drafts } = analytics;

  const trend = analytics.trend;
  const trendSent = trend.reduce((sum, point) => sum + point.sent, 0);
  const trendReplied = trend.reduce((sum, point) => sum + point.replied, 0);
  const peak = trend.reduce(
    (best, point) => (point.sent > best.sent ? point : best),
    { date: "", sent: 0, replied: 0 },
  );
  const dailyReplyRate = trend.map((point) =>
    point.sent > 0 ? Math.round((point.replied / point.sent) * 1000) / 10 : 0,
  );
  const sendingDays = trend.filter((point) => point.sent > 0).length;

  const contactedShare =
    analytics.totals.prospects > 0
      ? Math.round((analytics.totals.contacted / analytics.totals.prospects) * 100)
      : 0;
  const activeCampaignShare =
    analytics.campaigns.total > 0
      ? Math.round((analytics.campaigns.active / analytics.campaigns.total) * 100)
      : 0;
  const completedCampaigns = campaigns.filter((campaign) => campaign.status === "COMPLETED").length;

  const checklist = [
    {
      label: "Import prospects from a spreadsheet",
      done: analytics.totals.imported > 0,
      href: "/import",
    },
    {
      label: "Run evidence-based research",
      done: funnel.researched > 0,
      href: "/ai-research",
    },
    {
      label: "Generate your first email drafts",
      done: funnel.generated > 0,
      href: "/email-generator",
    },
    {
      label: "Approve a draft for sending",
      done: drafts.approvedEver > 0,
      href: "/email-generator",
    },
    {
      label: "Connect a sender email account",
      done: senderAccountCount > 0,
      href: "/email-accounts",
    },
    {
      label: "Configure compliance details",
      done: complianceConfigured,
      href: "/settings",
    },
    {
      label: "Launch a paced campaign",
      done: campaigns.length > 0,
      href: "/campaigns",
    },
    {
      label: "Review replies & performance",
      done: engagement.replied > 0,
      href: "/analytics",
    },
  ];
  const completedSteps = checklist.filter((item) => item.done).length;
  const completionPercent = Math.round((completedSteps / checklist.length) * 100);

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const monthLabel = now.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
  const activityByDay = new Map(
    trend.map((point) => [point.date, { sent: point.sent, replied: point.replied }]),
  );

  const replySegments = [
    { label: "Positive", value: engagement.positiveReplies, color: "#10b981" },
    { label: "Neutral", value: engagement.neutralReplies, color: "#0ea5e9" },
    { label: "Negative", value: engagement.negativeReplies, color: "#f43f5e" },
  ];

  const funnelStages = [
    { label: "Imported", value: funnel.imported },
    { label: "Researched", value: funnel.researched },
    { label: "Draft generated", value: funnel.generated },
    { label: "Approved", value: funnel.approved },
    { label: "Sent", value: funnel.sent },
    { label: "Delivered", value: funnel.delivered },
    { label: "Replied", value: funnel.replied },
  ];

  return (
    <div className="animate-fade-up space-y-6">
      <PageHeader
        eyebrow="Command center"
        title="Dashboard"
        description="Your workspace at a glance — pipeline health, outbound activity, campaign momentum and the drafts waiting for review."
        actions={
          <>
            <span className="hidden items-center gap-1.5 rounded-full border border-sage-200/80 bg-white/80 px-3 py-1.5 text-[11px] font-medium text-sage-600 shadow-sm sm:inline-flex">
              <CalendarDays className="h-3.5 w-3.5 text-emerald-600" />
              {now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
            </span>
            <Button asChild size="sm" className="h-10 rounded-xl px-4">
              <Link href="/campaigns/new">
                <Plus className="h-3.5 w-3.5" /> New campaign
              </Link>
            </Button>
          </>
        }
      />

      {!complianceConfigured ? (
        <div className="relative flex flex-col gap-4 overflow-hidden rounded-2xl border border-amber-200/80 bg-gradient-to-r from-amber-50 via-amber-50/80 to-white p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex items-start gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 ring-1 ring-inset ring-amber-200/80">
              <TriangleAlert className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-amber-950">Complete your settings before sending</p>
              <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-amber-800">
                Add your sender details and compliance address so every campaign includes the required footer and unsubscribe link.
              </p>
            </div>
          </div>
          <Button
            asChild
            size="sm"
            variant="outline"
            className="h-9 shrink-0 self-start border-amber-300 bg-white text-amber-900 hover:border-amber-400 hover:bg-amber-50 sm:self-auto"
          >
            <Link href="/settings">
              Complete settings <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      ) : null}

      {/* KPI row */}
      <section aria-label="Key metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Prospects"
          value={formatNumber(analytics.totals.prospects)}
          hint={`${formatNumber(analytics.totals.imported)} imported · ${formatNumber(analytics.totals.contacted)} contacted`}
          icon={<Users className="h-5 w-5" />}
          tone="sage"
          meter={{ value: contactedShare, tone: "sage" }}
          href="/prospects"
          hrefLabel="View prospects"
        />
        <StatCard
          label="Campaigns"
          value={formatNumber(analytics.campaigns.total)}
          hint={`${formatNumber(analytics.campaigns.active)} active · ${formatNumber(reviewQueue.length)} drafts in review`}
          icon={<Send className="h-5 w-5" />}
          tone="teal"
          meter={{ value: activeCampaignShare, tone: "teal" }}
          href="/campaigns"
          hrefLabel="Manage campaigns"
        />
        <StatCard
          label="Emails sent"
          value={formatNumber(engagement.sent)}
          hint={`${formatNumber(engagement.delivered)} delivered · ${formatPercent(engagement.deliveryRate)} delivery rate`}
          icon={<MailCheck className="h-5 w-5" />}
          tone="emerald"
          sparkline={trend.map((point) => point.sent)}
          sparkTone="emerald"
          href="/analytics"
          hrefLabel="Open analytics"
        />
        <StatCard
          label="Reply rate"
          value={formatPercent(engagement.replyRate)}
          hint={`${formatNumber(engagement.replied)} replies · ${formatNumber(engagement.positiveReplies)} positive`}
          icon={<MessageSquareReply className="h-5 w-5" />}
          tone="amber"
          sparkline={dailyReplyRate}
          sparkTone="amber"
          href="/analytics"
          hrefLabel="View performance"
        />
      </section>

      <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-12">
        {/* Outbound activity */}
        <Card className="flex flex-col overflow-hidden lg:col-span-2 xl:col-span-8">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-emerald-400/[0.07] blur-3xl"
          />
          <CardHeader className="relative flex flex-col gap-4 p-5 pb-2 sm:flex-row sm:items-start sm:justify-between sm:p-6 sm:pb-2">
            <div className="flex items-start gap-3">
              <span className="icon-tile h-10 w-10 rounded-xl">
                <TrendingUp className="h-4 w-4" />
              </span>
              <div>
                <CardTitle className="text-base">Outbound activity</CardTitle>
                <CardDescription>Emails sent and replies recorded · last 14 days</CardDescription>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/70 bg-emerald-50/70 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                <span className="h-2.5 w-1.5 rounded-sm bg-gradient-to-b from-emerald-400 to-emerald-600" />
                {formatNumber(trendSent)} sent
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/70 bg-amber-50/70 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                <span className="h-2 w-2 rounded-full border-2 border-amber-500 bg-white" />
                {formatNumber(trendReplied)} replies
              </span>
            </div>
          </CardHeader>
          <CardContent className="relative flex flex-1 flex-col p-5 pt-2 sm:p-6 sm:pt-2">
            <div className="pb-5">
              <ActivityChart data={trend} height={280} />
            </div>
            <dl className="mt-auto grid grid-cols-1 gap-2.5 border-t border-sage-100 pt-4 sm:grid-cols-3">
              <div className="rounded-xl border border-sage-200/60 bg-gradient-to-b from-sage-50/70 to-white px-3.5 py-3">
                <dt className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-sage-500">
                  <span className="h-2.5 w-1.5 rounded-sm bg-gradient-to-b from-emerald-400 to-emerald-600" />
                  Sent · 14 days
                </dt>
                <dd className="mt-1.5 text-[20px] font-semibold leading-none tabular-nums tracking-[-0.03em] text-navy-950">
                  {formatNumber(trendSent)}
                </dd>
              </div>
              <div className="rounded-xl border border-sage-200/60 bg-gradient-to-b from-sage-50/70 to-white px-3.5 py-3">
                <dt className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-sage-500">
                  <span className="h-2 w-2 rounded-full border-2 border-amber-500 bg-white" />
                  Replies · 14 days
                </dt>
                <dd className="mt-1.5 text-[20px] font-semibold leading-none tabular-nums tracking-[-0.03em] text-navy-950">
                  {formatNumber(trendReplied)}
                </dd>
              </div>
              <div className="rounded-xl border border-sage-200/60 bg-gradient-to-b from-sage-50/70 to-white px-3.5 py-3">
                <dt className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-sage-500">
                  <span className="h-1.5 w-1.5 rounded-full bg-sage-400" />
                  Peak sending day
                </dt>
                <dd className="mt-1.5 text-[20px] font-semibold leading-none tracking-[-0.03em] text-navy-950">
                  {peak.sent > 0 ? (
                    <>
                      {formatNumber(peak.sent)}
                      <span className="ml-1.5 text-[11px] font-medium tracking-normal text-sage-500">
                        {shortDay(peak.date)}
                      </span>
                    </>
                  ) : (
                    <span className="text-sage-400">—</span>
                  )}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        {/* Reply breakdown */}
        <Card className="flex flex-col lg:col-span-2 xl:col-span-4">
          <CardHeader className="flex flex-row items-start justify-between gap-3 p-5 pb-3 sm:p-5 sm:pb-3">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50/80 text-amber-600 ring-1 ring-inset ring-amber-200/60">
                <MessageSquareReply className="h-4 w-4" />
              </span>
              <div>
                <CardTitle className="text-base">Reply breakdown</CardTitle>
                <CardDescription>Sentiment across received replies</CardDescription>
              </div>
            </div>
            <Link
              href="/analytics"
              className="inline-flex shrink-0 items-center gap-0.5 pt-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900"
            >
              Details <ArrowUpRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col p-5 pt-1 sm:p-5 sm:pt-1">
            <div className="pb-4">
              <DonutChart
                segments={replySegments}
                centerValue={formatPercent(engagement.replyRate)}
                centerLabel="Reply rate"
                emptyLabel="No data"
              />
            </div>
            <div className="mt-auto grid grid-cols-3 gap-2 border-t border-sage-100 pt-4">
              <div className="rounded-xl border border-sage-200/60 bg-sage-50/50 px-2.5 py-2.5 text-center">
                <p className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-sage-500">Delivered</p>
                <p className="mt-1 text-[17px] font-semibold leading-none tabular-nums tracking-[-0.02em] text-navy-950">
                  {formatNumber(engagement.delivered)}
                </p>
              </div>
              <div className="rounded-xl border border-sage-200/60 bg-sage-50/50 px-2.5 py-2.5 text-center">
                <p className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-sage-500">Bounced</p>
                <p className="mt-1 text-[17px] font-semibold leading-none tabular-nums tracking-[-0.02em] text-navy-950">
                  {formatNumber(engagement.bounced)}
                </p>
              </div>
              <div className="rounded-xl border border-sage-200/60 bg-sage-50/50 px-2.5 py-2.5 text-center">
                <p className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-sage-500">Unsub</p>
                <p className="mt-1 text-[17px] font-semibold leading-none tabular-nums tracking-[-0.02em] text-navy-950">
                  {formatNumber(engagement.unsubscribed)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Pipeline funnel */}
        <Card className="xl:col-span-4">
          <CardHeader className="flex flex-row items-start justify-between gap-3 p-5 pb-4 sm:p-5 sm:pb-4">
            <div className="flex items-start gap-3">
              <span className="icon-tile h-10 w-10 rounded-xl">
                <Workflow className="h-4 w-4" />
              </span>
              <div>
                <CardTitle className="text-base">Pipeline funnel</CardTitle>
                <CardDescription>Prospects moving through outreach</CardDescription>
              </div>
            </div>
            <Link
              href="/analytics"
              className="inline-flex shrink-0 items-center gap-0.5 pt-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900"
            >
              Details <ArrowUpRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent className="p-5 pt-0 sm:p-5 sm:pt-0">
            <FunnelChart stages={funnelStages} />
          </CardContent>
        </Card>

        {/* Campaign momentum */}
        <Card className="flex flex-col xl:col-span-4">
          <CardHeader className="flex flex-row items-start justify-between gap-3 p-5 pb-4 sm:p-5 sm:pb-4">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50/80 text-teal-700 ring-1 ring-inset ring-teal-200/60">
                <Send className="h-4 w-4" />
              </span>
              <div>
                <CardTitle className="text-base">Campaign momentum</CardTitle>
                <CardDescription>Delivery progress on recent campaigns</CardDescription>
              </div>
            </div>
            <Link
              href="/campaigns"
              className="inline-flex shrink-0 items-center gap-0.5 pt-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900"
            >
              All <ArrowUpRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col p-5 pt-0 sm:p-5 sm:pt-0">
            {campaigns.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-sage-200 bg-sage-50/40 px-4 py-8 text-center">
                <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-white text-teal-700 shadow-sm ring-1 ring-sage-200/70">
                  <Send className="h-4 w-4" />
                </span>
                <p className="text-[13px] font-semibold text-navy-900">No campaigns yet</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-sage-500">
                  Approve a draft, then launch a paced campaign to see progress here.
                </p>
                <Button asChild size="sm" className="mt-3 h-8">
                  <Link href="/campaigns/new">New campaign</Link>
                </Button>
              </div>
            ) : (
              <ul className="space-y-1">
                {campaigns.slice(0, 4).map((campaign) => {
                  const total = campaign.stats.total || 0;
                  const sent = campaign.stats.sent || 0;
                  const pct = total > 0 ? Math.round((sent / total) * 100) : 0;
                  return (
                    <li
                      key={campaign.id}
                      className="group -mx-2 rounded-xl px-2 py-2.5 transition-colors hover:bg-sage-50/70"
                    >
                      <div className="flex items-start gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-teal-50 to-emerald-50 text-[10.5px] font-bold text-teal-700 ring-1 ring-inset ring-teal-100">
                          {campaign.name.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              href={`/campaigns/${campaign.id}`}
                              className="min-w-0 flex-1 truncate text-[12.5px] font-semibold leading-5 text-navy-950 transition-colors hover:text-emerald-700"
                            >
                              {campaign.name}
                            </Link>
                            <span className="shrink-0">
                              <CampaignStatusBadge status={campaign.status} />
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center gap-2.5">
                            <Progress
                              value={pct}
                              className="h-1.5 bg-sage-100"
                              indicatorClassName="from-teal-500 to-emerald-400"
                            />
                            <span className="w-8 shrink-0 text-right text-[10.5px] font-semibold tabular-nums text-sage-600">
                              {pct}%
                            </span>
                          </div>
                          <p className="mt-1.5 text-[10.5px] text-sage-500">
                            {formatNumber(sent)} of {formatNumber(total)} sent
                            {campaign.stats.replied > 0
                              ? ` · ${formatNumber(campaign.stats.replied)} replied`
                              : ""}
                          </p>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="mt-auto grid grid-cols-3 gap-2 border-t border-sage-100 pt-4">
              <div>
                <p className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-sage-500">Total</p>
                <p className="mt-1 text-[15px] font-semibold leading-none tabular-nums tracking-[-0.02em] text-navy-950">
                  {formatNumber(analytics.campaigns.total)}
                </p>
              </div>
              <div>
                <p className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-sage-500">Active</p>
                <p className="mt-1 text-[15px] font-semibold leading-none tabular-nums tracking-[-0.02em] text-emerald-700">
                  {formatNumber(analytics.campaigns.active)}
                </p>
              </div>
              <div>
                <p className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-sage-500">Completed</p>
                <p className="mt-1 text-[15px] font-semibold leading-none tabular-nums tracking-[-0.02em] text-navy-950">
                  {formatNumber(completedCampaigns)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Calendar */}
        <Card className="flex flex-col xl:col-span-4">
          <CardHeader className="flex flex-row items-start justify-between gap-3 p-5 pb-4 sm:p-5 sm:pb-4">
            <div className="flex items-start gap-3">
              <span className="icon-tile h-10 w-10 rounded-xl">
                <CalendarDays className="h-4 w-4" />
              </span>
              <div>
                <CardTitle className="text-base">Calendar</CardTitle>
                <CardDescription>{monthLabel}</CardDescription>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-sage-200 bg-sage-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-sage-500">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Today
            </span>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col p-5 pt-0 sm:p-5 sm:pt-0">
            <div className="grid grid-cols-7 gap-1 pb-4 text-center">
              {["S", "M", "T", "W", "T", "F", "S"].map((day, index) => (
                <div
                  key={`${day}-${index}`}
                  className="pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-sage-400"
                >
                  {day}
                </div>
              ))}
              {Array.from({ length: totalCells }, (_, index) => {
                const dayNum = index - firstWeekday + 1;
                const inMonth = dayNum >= 1 && dayNum <= daysInMonth;
                if (!inMonth) {
                  return <div key={index} aria-hidden className="aspect-square" />;
                }
                const isToday = dayNum === now.getDate();
                const dateKey = `${year}-${String(month + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
                const dayActivity = activityByDay.get(dateKey);
                const hasActivity = Boolean(dayActivity && dayActivity.sent > 0);
                return (
                  <div
                    key={index}
                    aria-label={isToday ? `${dayNum}, today` : undefined}
                    aria-current={isToday ? "date" : undefined}
                    className={cn(
                      "relative flex aspect-square items-center justify-center rounded-xl text-[12px] transition-colors",
                      isToday
                        ? "bg-gradient-to-br from-emerald-500 to-teal-600 font-semibold text-white shadow-[0_8px_18px_-8px_rgba(5,150,105,0.7)]"
                        : hasActivity
                          ? "bg-emerald-50/70 font-semibold text-navy-900 ring-1 ring-inset ring-emerald-100 hover:bg-emerald-50"
                          : "font-medium text-navy-900 hover:bg-sage-50",
                    )}
                  >
                    {dayNum}
                    {hasActivity ? (
                      <span
                        aria-hidden
                        className={cn(
                          "absolute bottom-1 h-1 w-1 rounded-full",
                          isToday
                            ? "bg-white/90"
                            : dayActivity!.replied > 0
                              ? "bg-amber-400"
                              : "bg-emerald-500",
                        )}
                      />
                    ) : null}
                  </div>
                );
              })}
            </div>
            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-sage-100 pt-3.5 text-[10.5px] text-sage-500">
              <span>
                {sendingDays} sending {sendingDays === 1 ? "day" : "days"} in the last 14 days
              </span>
              <span className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Sent
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400" /> Replied
                </span>
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-12">
        {/* Review queue */}
        <Card className="overflow-hidden xl:col-span-8">
          <CardHeader className="flex flex-row items-start justify-between gap-3 p-5 pb-4 sm:p-6 sm:pb-4">
            <div className="flex items-start gap-3">
              <span className="icon-tile h-10 w-10 rounded-xl">
                <FileText className="h-4 w-4" />
              </span>
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  Drafts in review
                  {reviewQueue.length > 0 ? (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-emerald-700 ring-1 ring-inset ring-emerald-200/70">
                      {reviewQueue.length}
                    </span>
                  ) : null}
                </CardTitle>
                <CardDescription>Latest generated emails waiting for a human decision</CardDescription>
              </div>
            </div>
            <Link
              href="/email-generator"
              className="inline-flex shrink-0 items-center gap-1 pt-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900"
            >
              Open generator <ArrowUpRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent className="p-5 pt-0 sm:p-6 sm:pt-0">
            {reviewQueue.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-sage-200 bg-sage-50/40 px-6 py-10 text-center">
                <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-white text-emerald-600 shadow-sm ring-1 ring-sage-200/70">
                  <Sparkles className="h-5 w-5" />
                </span>
                <p className="text-sm font-semibold text-navy-950">No drafts waiting for review</p>
                <p className="mt-1 max-w-sm text-xs leading-relaxed text-sage-500">
                  Generated emails appear here for editing and approval before anything can be sent.
                </p>
                <Button asChild size="sm" className="mt-4 h-8">
                  <Link href="/email-generator">Generate emails</Link>
                </Button>
              </div>
            ) : (
              <>
                <div className="hidden items-center gap-3 rounded-lg bg-sage-50/70 px-3 pb-2 pt-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-sage-500 sm:flex">
                  <span className="h-9 w-9 shrink-0" aria-hidden />
                  <span className="flex-1">Prospect / subject</span>
                  <span className="w-24 text-center">Status</span>
                  <span className="w-24 text-right">Created</span>
                  <span className="w-8" aria-hidden />
                </div>
                <ul className="mt-1 divide-y divide-sage-100/80">
                  {reviewQueue.slice(0, 6).map((draft) => (
                    <li
                      key={draft.id}
                      className="group -mx-2 flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-sage-50/70"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-50 via-teal-50 to-sage-100 text-[11px] font-bold text-emerald-800 ring-1 ring-inset ring-emerald-100">
                        {draft.prospect.companyName.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/prospects/${draft.prospect.id}`}
                          className="block truncate text-[13px] font-semibold text-navy-950 transition-colors hover:text-emerald-700"
                        >
                          {draft.prospect.companyName}
                        </Link>
                        <p className="mt-0.5 truncate text-[11.5px] text-sage-500">
                          {draft.subject || draft.prospect.contactName || draft.prospect.email}
                        </p>
                      </div>
                      <span className="hidden w-24 justify-center sm:flex">
                        <DraftStatusBadge status={draft.status} />
                      </span>
                      <span className="hidden w-24 text-right text-[11px] text-sage-400 sm:block">
                        {formatRelative(draft.createdAt)}
                      </span>
                      <Button
                        asChild
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 shrink-0 rounded-lg p-0 text-sage-400 transition-colors group-hover:bg-white group-hover:text-emerald-700 group-hover:shadow-sm"
                      >
                        <Link
                          href={`/email-generator?draft=${draft.id}`}
                          aria-label={`Review draft for ${draft.prospect.companyName}`}
                        >
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      </Button>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex items-center justify-between border-t border-sage-100 pt-3 text-[11px] text-sage-500">
                  <span>
                    Showing {Math.min(6, reviewQueue.length)} of {reviewQueue.length} drafts
                  </span>
                  <Link href="/email-generator" className="link-accent inline-flex items-center gap-1 text-[11px]">
                    Review all <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Getting started */}
        <Card className="xl:col-span-4">
          <CardHeader className="p-5 pb-4 sm:p-5 sm:pb-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="icon-tile h-10 w-10 rounded-xl">
                  <ListChecks className="h-4 w-4" />
                </span>
                <div>
                  <CardTitle className="text-base">Getting started</CardTitle>
                  <CardDescription>
                    {completedSteps} of {checklist.length} steps complete
                  </CardDescription>
                </div>
              </div>
              <span className="rounded-full border border-emerald-200/70 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold tabular-nums text-emerald-700">
                {completionPercent}%
              </span>
            </div>
            <Progress
              value={completionPercent}
              className="mt-4 h-1.5 bg-sage-100"
              indicatorClassName="from-teal-500 to-emerald-400"
            />
          </CardHeader>
          <CardContent className="p-5 pt-0 sm:p-5 sm:pt-0">
            <ol className="space-y-0.5">
              {checklist.map((item, index) => (
                <li key={index}>
                  <Link
                    href={item.href}
                    className="group flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-sage-50/80"
                  >
                    <span
                      className={cn(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9.5px] font-bold tabular-nums ring-1 ring-inset transition-colors",
                        item.done
                          ? "bg-emerald-500 text-white ring-emerald-500"
                          : "bg-white text-sage-500 ring-sage-200 group-hover:text-emerald-700 group-hover:ring-emerald-300",
                      )}
                    >
                      {item.done ? <Check className="h-3 w-3" strokeWidth={3} /> : index + 1}
                    </span>
                    <span
                      className={cn(
                        "flex-1 text-[12.5px] leading-snug transition-colors",
                        item.done ? "text-sage-400" : "font-medium text-navy-900 group-hover:text-emerald-800",
                      )}
                    >
                      {item.label}
                    </span>
                    {item.done ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                    ) : (
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-sage-300 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-emerald-600" />
                    )}
                  </Link>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </div>

      {/* Next-step banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0f3d31] via-emerald-800 to-teal-900 p-5 text-white shadow-[0_24px_50px_-24px_rgba(6,78,59,0.75)] sm:p-6 lg:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 grid-pattern-dark opacity-60" />
          <div className="absolute -right-12 -top-20 h-56 w-56 rounded-full bg-emerald-300/20 blur-3xl" />
          <div className="absolute -bottom-24 left-1/3 h-48 w-48 rounded-full bg-teal-950/40 blur-2xl" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/10 via-transparent to-white/[0.04]" />
        </div>
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
          <div className="flex min-w-0 items-start gap-4">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white ring-1 ring-inset ring-white/20">
              <FileText className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-lg font-semibold tracking-[-0.015em] text-white">
                  Create your next campaign
                </h3>
                <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-emerald-50/90">
                  Next step
                </span>
              </div>
              <p className="mt-1.5 max-w-2xl text-[12.5px] leading-relaxed text-emerald-50/80">
                Turn approved drafts into a paced, compliance-ready sequence — or generate fresh emails first.
              </p>
              <div className="mt-3 flex items-center gap-1.5 text-[10.5px] font-medium text-emerald-50/70">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                Human approval required before any send
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2 lg:justify-end">
            <Button
              asChild
              variant="outline"
              size="sm"
              className="border-0 bg-white text-emerald-900 shadow-lg shadow-emerald-950/25 hover:bg-emerald-50 hover:text-emerald-950"
            >
              <Link href="/campaigns/new">
                <Plus className="h-3.5 w-3.5" /> New campaign
              </Link>
            </Button>
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="bg-white/10 text-white ring-1 ring-inset ring-white/20 hover:bg-white/20 hover:text-white"
            >
              <Link href="/email-generator">
                <Sparkles className="h-3.5 w-3.5" /> Generate emails
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
