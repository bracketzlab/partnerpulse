import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  AtSign,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Inbox,
  MailCheck,
  MessageSquareReply,
  PenLine,
  Send,
  Sparkles,
  TriangleAlert,
  Users,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { getAnalytics } from "@/lib/analytics";
import { listCampaigns } from "@/lib/campaigns/query";
import { isComplianceAddressConfigured } from "@/lib/email/send";
import { ensureSmtpAccountForOrganization } from "@/lib/email/accounts";
import { isGmailConfigured } from "@/lib/email/gmail";
import { formatDateTime, formatNumber, formatRelative } from "@/lib/format";
import { PageHeader } from "@/components/layout/page-header";
import { CampaignStatusBadge, DraftStatusBadge, ProspectStatusBadge } from "@/components/status-badges";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

function StatCard({
  label,
  value,
  hint,
  icon,
  href,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: React.ReactNode;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="group rounded-xl border bg-white p-5 shadow-card transition hover:border-teal-200 hover:shadow-elevated"
    >
      <div className="flex items-start justify-between">
        <p className="text-[12px] font-medium uppercase tracking-wider text-slate-500">{label}</p>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-50 text-slate-500 ring-1 ring-slate-100 transition group-hover:bg-teal-50 group-hover:text-teal-700 group-hover:ring-teal-100">
          {icon}
        </span>
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight text-navy-950">{value}</p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </Link>
  );
}

export default async function DashboardPage() {
  const session = await requireUser();
  const organizationId = session.user.organizationId;
  await ensureSmtpAccountForOrganization(organizationId);

  const [
    analytics,
    campaigns,
    reviewQueue,
    recentActivity,
    senderAccountCount,
    resendAccountCount,
    needsResearchCount,
  ] = await Promise.all([
    getAnalytics(organizationId),
    listCampaigns(organizationId),
    prisma.emailDraft.findMany({
      where: { organizationId, isCurrent: true, status: "DRAFT" },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: {
        prospect: { select: { id: true, companyName: true, contactName: true, email: true, status: true, priority: true } },
      },
    }),
    prisma.activityLog.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      take: 8,
      include: { user: { select: { name: true } } },
    }),
    prisma.emailAccount.count({ where: { organizationId } }),
    prisma.emailAccount.count({ where: { organizationId, provider: "RESEND", status: "CONNECTED" } }),
    prisma.prospect.count({
      where: { organizationId, status: { in: ["NEW", "RESEARCH_PENDING"] } },
    }),
  ]);

  const organization = session.user.organization;
  const complianceConfigured = isComplianceAddressConfigured(organization);
  const gmailConfigured = isGmailConfigured();

  const checklist = [
    {
      label: "Import or add prospects",
      done: analytics.totals.prospects > 0,
      href: "/import",
      cta: "Import data",
    },
    {
      label: "Run AI research on prospects",
      done: analytics.funnel.researched > 0,
      href: "/ai-research",
      cta: "Start research",
    },
    {
      label: "Review and approve an email",
      done: analytics.funnel.approved > 0 || analytics.funnel.sent > 0,
      href: "/email-generator",
      cta: "Review drafts",
    },
    {
      label: "Connect a sender account",
      done: senderAccountCount > 0,
      href: "/email-accounts",
      cta: "Connect account",
    },
    {
      label: "Add your registered postal address",
      done: complianceConfigured,
      href: "/settings",
      cta: "Complete settings",
    },
  ];
  const completedSteps = checklist.filter((step) => step.done).length;

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={`${organization.name} workspace`}
        title={`Good to see you, ${session.user.name.split(" ")[0]}`}
        description="Your research-led outreach command centre. Review drafts, keep sending compliant, and track what earns a reply."
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/import">
                <Sparkles className="mr-1.5 h-4 w-4" /> Import prospects
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/campaigns/new">
                <Send className="mr-1.5 h-4 w-4" /> New campaign
              </Link>
            </Button>
          </>
        }
      />

      {!complianceConfigured ? (
        <div className="mb-6 flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="text-sm font-semibold text-amber-900">Add your registered postal address before sending</p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-amber-800/90">
                Outreach emails must include a real sender postal address and unsubscribe link. PartnerPulse blocks
                sending until Settings → Sender &amp; compliance is complete.
              </p>
            </div>
          </div>
          <Button asChild size="sm" variant="outline" className="shrink-0 border-amber-300 bg-white text-amber-900 hover:bg-amber-100">
            <Link href="/settings">Complete settings</Link>
          </Button>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Prospects"
          value={formatNumber(analytics.totals.prospects)}
          hint={`${formatNumber(analytics.totals.imported)} imported from files`}
          icon={<Users className="h-4 w-4" />}
          href="/prospects"
        />
        <StatCard
          label="Awaiting review"
          value={formatNumber(reviewQueue.length > 0 || analytics.funnel.generated > analytics.funnel.approved ? Math.max(reviewQueue.length, 0) : 0)}
          hint="Current drafts needing approval"
          icon={<ClipboardCheck className="h-4 w-4" />}
          href="/email-generator"
        />
        <StatCard
          label="Emails sent"
          value={formatNumber(analytics.engagement.sent)}
          hint={`${analytics.engagement.replied} replies · ${analytics.engagement.positiveReplies} positive`}
          icon={<MailCheck className="h-4 w-4" />}
          href="/analytics"
        />
        <StatCard
          label="Active campaigns"
          value={formatNumber(analytics.campaigns.active)}
          hint={`${formatNumber(analytics.engagement.queued)} emails queued`}
          icon={<Send className="h-4 w-4" />}
          href="/campaigns"
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="flex items-center gap-2">
                  Review queue
                  {reviewQueue.length > 0 ? <Badge variant="warning">{reviewQueue.length}</Badge> : null}
                </CardTitle>
                <CardDescription>AI-drafted emails wait here until you approve or reject them.</CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href="/email-generator">
                  Open generator <ArrowRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {reviewQueue.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center">
                  <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-teal-50 text-teal-700">
                    <CheckCircle2 className="h-5 w-5" />
                  </span>
                  <p className="text-sm font-medium text-navy-900">Nothing waiting for review</p>
                  <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                    {needsResearchCount > 0
                      ? `${needsResearchCount} prospect${needsResearchCount === 1 ? " still needs" : "s still need"} research before an email can be drafted.`
                      : "Research prospects, then generate a draft in the tone you want."}
                  </p>
                  <div className="mt-3 flex gap-2">
                    <Button asChild size="sm" variant="outline">
                      <Link href="/ai-research">AI Research</Link>
                    </Button>
                    <Button asChild size="sm">
                      <Link href="/email-generator">Email Generator</Link>
                    </Button>
                  </div>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {reviewQueue.map((draft) => (
                    <li key={draft.id}>
                      <Link
                        href={`/email-generator?draft=${draft.id}`}
                        className="flex items-center gap-3 rounded-lg px-2 py-3 transition hover:bg-slate-50"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-medium text-navy-950">{draft.prospect.companyName}</p>
                            <ProspectStatusBadge status={draft.prospect.status} />
                          </div>
                          <p className="mt-0.5 truncate text-[13px] text-slate-600">{draft.subject}</p>
                          <p className="mt-0.5 truncate text-xs text-slate-400">
                            {draft.prospect.email || "No recipient email"} · v{draft.version} · {formatRelative(draft.createdAt)}
                          </p>
                        </div>
                        <div className="hidden text-right sm:block">
                          <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">Confidence</p>
                          <p className="text-sm font-semibold text-navy-900">{draft.confidenceScore}%</p>
                        </div>
                        <DraftStatusBadge status={draft.status} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Campaign performance</CardTitle>
                <CardDescription>Recent sending campaigns and their pace.</CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href="/campaigns">
                  All campaigns <ArrowRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {campaigns.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center">
                  <Send className="mb-2 h-5 w-5 text-slate-400" />
                  <p className="text-sm font-medium text-navy-900">No campaigns yet</p>
                  <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                    Campaigns only ever include prospects with a current, approved email — nothing is sent automatically
                    without your review.
                  </p>
                  <Button asChild size="sm" className="mt-3">
                    <Link href="/campaigns/new">Create your first campaign</Link>
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  {campaigns.slice(0, 5).map((campaign) => {
                    const total = campaign.stats.total || 1;
                    const sentPct = Math.round((campaign.stats.sent / total) * 100);
                    const repliedPct = Math.round((campaign.stats.replied / total) * 100);
                    return (
                      <Link
                        key={campaign.id}
                        href={`/campaigns/${campaign.id}`}
                        className="block rounded-lg border border-slate-100 p-3.5 transition hover:border-teal-200 hover:bg-slate-50/60"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-navy-950">{campaign.name}</p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {campaign.emailAccount.displayName} · {campaign.emailAccount.email}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs tabular-nums text-slate-500">
                              {campaign.stats.sent}/{campaign.stats.total} sent
                            </span>
                            <CampaignStatusBadge status={campaign.status} />
                          </div>
                        </div>
                        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div className="flex h-full">
                            <div className="h-full bg-teal-500" style={{ width: `${sentPct}%` }} />
                            <div className="h-full bg-sky-400" style={{ width: `${repliedPct}%` }} />
                          </div>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                          <span className="text-teal-700">{campaign.stats.sent} sent</span>
                          <span>{campaign.stats.delivered} delivered</span>
                          <span>{campaign.stats.replied} replied</span>
                          <span>{campaign.stats.bounced} bounced</span>
                          <span>{campaign.stats.failed} failed</span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Getting set up</CardTitle>
                <Badge variant={completedSteps === checklist.length ? "success" : "outline"}>
                  {completedSteps}/{checklist.length} done
                </Badge>
              </div>
              <CardDescription>Follow this path from spreadsheet to sent campaign.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-1">
              {checklist.map((step) => (
                <div key={step.label} className="flex items-center gap-3 rounded-lg px-1 py-2">
                  {step.done ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-teal-600" />
                  ) : (
                    <Circle className="h-5 w-5 shrink-0 text-slate-300" />
                  )}
                  <span className={`flex-1 text-sm ${step.done ? "text-slate-500 line-through decoration-slate-300" : "font-medium text-navy-900"}`}>
                    {step.label}
                  </span>
                  {!step.done ? (
                    <Link href={step.href} className="text-xs font-medium text-teal-700 hover:underline">
                      {step.cta}
                    </Link>
                  ) : null}
                </div>
              ))}
              {!gmailConfigured ? (
                <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-500">
                  Gmail OAuth is not configured in this environment yet — you can connect a Resend sender account
                  instead, or add Google OAuth credentials to the server environment.
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Delivery snapshot</CardTitle>
              <CardDescription>All-time outreach outcomes from connected providers.</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-3">
                {[
                  { label: "Sent", value: analytics.engagement.sent, icon: <Send className="h-3.5 w-3.5" /> },
                  { label: "Delivered", value: analytics.engagement.delivered, icon: <MailCheck className="h-3.5 w-3.5" /> },
                  { label: "Replied", value: analytics.engagement.replied, icon: <MessageSquareReply className="h-3.5 w-3.5" /> },
                  { label: "Positive replies", value: analytics.engagement.positiveReplies, icon: <Sparkles className="h-3.5 w-3.5" /> },
                  { label: "Unsubscribed", value: analytics.engagement.unsubscribed, icon: <AtSign className="h-3.5 w-3.5" /> },
                  { label: "Suppressed", value: analytics.engagement.suppressed, icon: <Inbox className="h-3.5 w-3.5" /> },
                ].map((item) => (
                  <div key={item.label} className="rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2.5">
                    <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                      {item.icon} {item.label}
                    </dt>
                    <dd className="mt-1 text-lg font-semibold tabular-nums text-navy-950">{formatNumber(item.value)}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
                Opens are not tracked or reported. Reply rate: {analytics.engagement.replyRate}% · bounce rate:{" "}
                {analytics.engagement.bounceRate}%
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent activity</CardTitle>
              <CardDescription>The latest actions across your workspace.</CardDescription>
            </CardHeader>
            <CardContent>
              {recentActivity.length === 0 ? (
                <p className="text-sm text-slate-500">Activity will appear here as your team works.</p>
              ) : (
                <ol className="relative space-y-4 border-l border-slate-200 pl-4">
                  {recentActivity.map((item) => (
                    <li key={item.id} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full border-2 border-white bg-teal-500" />
                      <p className="text-[13px] leading-snug text-navy-900">{item.description}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {item.user?.name ? `${item.user.name} · ` : ""}
                        {formatRelative(item.createdAt)}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
