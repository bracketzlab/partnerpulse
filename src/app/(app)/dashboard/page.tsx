import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock3,
  FileText,
  ListChecks,
  Plus,
  Sparkles,
  TriangleAlert,
  UploadCloud,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { getAnalytics } from "@/lib/analytics";
import { listCampaigns } from "@/lib/campaigns/query";
import { isComplianceAddressConfigured } from "@/lib/email/send";
import { ensureSmtpAccountForOrganization } from "@/lib/email/accounts";
import { formatDateTime, formatNumber } from "@/lib/format";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

function StatCard({
  label,
  value,
  change,
  linkText,
  href,
}: {
  label: string;
  value: string;
  change?: string;
  linkText: string;
  href: string;
}) {
  return (
    <Card className="group relative overflow-hidden transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-200/80 hover:shadow-elevated">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-emerald-400/0 blur-2xl transition-colors duration-300 group-hover:bg-emerald-400/10"
      />
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
          {label}
        </CardTitle>
        <Link
          href={href}
          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-700 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50"
        >
          {linkText}
          <ArrowUpRight className="h-3 w-3" />
        </Link>
      </CardHeader>
      <CardContent>
        <div className="text-[30px] font-semibold leading-none tracking-[-0.03em] text-navy-950">{value}</div>
        {change ? (
          <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {change}
          </p>
        ) : null}
      </CardContent>
    </Card>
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
    senderAccountCount,
  ] = await Promise.all([
    getAnalytics(organizationId),
    listCampaigns(organizationId),
    prisma.emailDraft.findMany({
      where: { organizationId, isCurrent: true, status: "DRAFT" },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: {
        prospect: { select: { id: true, companyName: true, contactName: true, email: true, status: true, priority: true } },
      },
    }),
    prisma.emailAccount.count({ where: { organizationId } }),
  ]);

  const organization = session.user.organization;
  const complianceConfigured = isComplianceAddressConfigured(organization);

  const checklist = [
    {
      label: "Research current events for article ideas",
      done: analytics.funnel.researched > 0,
      href: "/ai-research",
    },
    {
      label: "Schedule interviews with experts",
      done: false,
      href: "/campaigns",
    },
    {
      label: "Collaborate with editors and fellow journalists through the app's sharing",
      done: analytics.funnel.approved > 0,
      href: "/email-generator",
    },
    {
      label: "Gather background information and data",
      done: complianceConfigured,
      href: "/settings",
    },
    {
      label: "Outline upcoming articles",
      done: analytics.totals.prospects > 0,
      href: "/prospects",
    },
    {
      label: "Commenting functions to solicit feedback and improve article quality",
      done: false,
      href: "/analytics",
    },
    {
      label: "Manage deadlines and schedules",
      done: senderAccountCount > 0,
      href: "/email-accounts",
    },
    {
      label: "Monitor analytics",
      done: false,
      href: "/analytics",
    },
  ];

  // Get current date for calendar
  const now = new Date();
  const currentMonth = now.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const currentDay = now.getDate();

  return (
    <div className="animate-fade-up max-w-7xl">
      <PageHeader
        eyebrow="Workspace overview"
        title="Dashboard"
        description="Your workspace at a glance — pipeline totals, recent content, calendar and to-dos."
        actions={
          <Button asChild size="sm">
            <Link href="/campaigns/new">
              <Plus className="mr-1 h-3.5 w-3.5" /> New campaign
            </Link>
          </Button>
        }
      />

      {!complianceConfigured ? (
        <div className="alert-warning mb-6 items-center justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 ring-1 ring-amber-200/80">
              <TriangleAlert className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-amber-950">Complete your settings before sending</p>
              <p className="mt-0.5 text-xs leading-relaxed text-amber-800">
                Configure your sender information and compliance settings to start sending campaigns.
              </p>
            </div>
          </div>
          <Button
            asChild
            size="sm"
            variant="outline"
            className="shrink-0 border-amber-300 bg-white text-amber-900 hover:border-amber-400 hover:bg-amber-50"
          >
            <Link href="/settings">Complete settings</Link>
          </Button>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left Column */}
        <div className="space-y-6">
          {/* Top Row Stats */}
          <div className="grid gap-4 sm:grid-cols-2">
            <StatCard
              label="Files"
              value={formatNumber(analytics.totals.prospects)}
              change={`+${formatNumber(analytics.totals.imported)} in the last 24 hours`}
              linkText="Open"
              href="/prospects"
            />
            <StatCard
              label="Newsletters"
              value={formatNumber(campaigns.length)}
              change={`+${analytics.campaigns.active} in the last 24 hours`}
              linkText="Open"
              href="/campaigns"
            />
          </div>

          {/* Form Card */}
          <Card className="overflow-hidden">
            <div aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 via-emerald-300 to-transparent" />
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <span className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100">
                  <Sparkles className="h-4 w-4" />
                </span>
                <CardTitle>Form</CardTitle>
                <CardDescription className="mt-1">
                  +{reviewQueue.length} completed in the last 24 hours
                </CardDescription>
              </div>
              <Link href="/email-generator" className="link-accent inline-flex items-center gap-1 text-xs">
                Open <ArrowUpRight className="h-3 w-3" />
              </Link>
            </CardHeader>
            <CardContent>
              <div className="flex items-end gap-2">
                <div className="text-[42px] font-semibold leading-none tracking-[-0.04em] text-navy-950">
                  {formatNumber(analytics.funnel.generated)}
                </div>
                <span className="pb-1.5 text-xs font-medium text-slate-400">total generated</span>
              </div>
            </CardContent>
          </Card>

          {/* Create Content Card */}
          <Card className="overflow-hidden border-0 bg-gradient-to-br from-emerald-600 via-emerald-500 to-teal-700 text-white shadow-[0_24px_50px_-24px_rgba(16,185,129,0.75)]">
            <div aria-hidden className="pointer-events-none absolute inset-0">
              <div className="absolute -right-12 -top-16 h-52 w-52 rounded-full bg-white/15 blur-2xl" />
              <div className="absolute -bottom-20 left-1/3 h-44 w-44 rounded-full bg-gray-900/20 blur-2xl" />
              <div className="absolute inset-0 dot-pattern-dark opacity-40" />
            </div>
            <CardHeader className="relative">
              <span className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white ring-1 ring-white/25">
                <FileText className="h-4 w-4" />
              </span>
              <CardTitle className="text-lg text-white">Create content</CardTitle>
              <CardDescription className="text-emerald-50/90">Let&apos;s create new content right now</CardDescription>
            </CardHeader>
            <CardContent className="relative">
              <Button
                asChild
                variant="outline"
                className="border-0 bg-white text-emerald-800 shadow-lg shadow-emerald-950/20 hover:bg-emerald-50 hover:text-emerald-900"
              >
                <Link href="/campaigns/new">
                  <Plus className="mr-1 h-4 w-4" />
                  Create content
                </Link>
              </Button>
            </CardContent>
          </Card>

          {/* New Files */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
              <CardTitle className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                  <UploadCloud className="h-3.5 w-3.5" />
                </span>
                New files
              </CardTitle>
              <Link href="/prospects" className="link-accent inline-flex items-center gap-1 text-xs">
                Open all <ArrowUpRight className="h-3 w-3" />
              </Link>
            </CardHeader>
            <CardContent>
              <div className="space-y-1">
                <div className="flex items-center justify-between px-2 pb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  <span className="flex-1">Name</span>
                  <span className="w-24 text-center">Source</span>
                  <span className="w-24 text-right">Date</span>
                </div>
                {reviewQueue.slice(0, 8).length > 0 ? (
                  reviewQueue.slice(0, 8).map((draft) => (
                    <div
                      key={draft.id}
                      className="-mx-2 flex items-center justify-between rounded-xl px-2.5 py-2.5 text-sm transition-colors hover:bg-emerald-50/40"
                    >
                      <Link
                        href={`/prospects/${draft.prospect.id}`}
                        className="flex-1 truncate font-medium text-navy-900 transition-colors hover:text-emerald-700"
                      >
                        {draft.prospect.companyName}
                      </Link>
                      <span className="flex w-24 justify-center text-xs text-slate-500">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            draft.prospect.status === "RESEARCHED"
                              ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {draft.prospect.status === "RESEARCHED" ? "Saved" : "Upload"}
                        </span>
                      </span>
                      <span className="w-24 text-right text-xs text-slate-400">
                        {formatDateTime(draft.createdAt).split(" ")[0]}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-200 py-8 text-center">
                    <Clock3 className="mb-2 h-5 w-5 text-slate-300" />
                    <p className="text-sm text-slate-500">No files yet</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column */}
        <div className="space-y-6">
          {/* Calendar */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100">
                    <CalendarDays className="h-3.5 w-3.5" />
                  </span>
                  Calendar
                </CardTitle>
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                  {currentMonth}
                </span>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-7 gap-1.5 text-center">
                {["SU", "MO", "TU", "WE", "TH", "FR", "SA"].map((day) => (
                  <div key={day} className="pb-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                    {day}
                  </div>
                ))}
                {Array.from({ length: 35 }, (_, i) => {
                  const dayNum = i - new Date(now.getFullYear(), now.getMonth(), 1).getDay() + 1;
                  const isCurrentMonth =
                    dayNum > 0 && dayNum <= new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
                  const isToday = dayNum === currentDay && isCurrentMonth;

                  return (
                    <div
                      key={i}
                      className={`flex aspect-square items-center justify-center rounded-xl text-[13px] transition-colors ${
                        isToday
                          ? "bg-gradient-to-br from-emerald-500 to-emerald-600 font-semibold text-white shadow-[0_8px_18px_-8px_rgba(16,185,129,0.8)]"
                          : isCurrentMonth
                            ? "cursor-pointer font-medium text-navy-900 hover:bg-emerald-50"
                            : "text-slate-300"
                      }`}
                    >
                      {isCurrentMonth ? dayNum : ""}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* To do list */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
              <CardTitle className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100">
                  <ListChecks className="h-3.5 w-3.5" />
                </span>
                To do list
              </CardTitle>
              <Link href="/prospects" className="link-accent inline-flex items-center gap-1 text-xs">
                Add more <Plus className="h-3 w-3" />
              </Link>
            </CardHeader>
            <CardContent>
              <div className="space-y-1">
                {checklist.map((item, index) => (
                  <label
                    key={index}
                    htmlFor={`todo-${index}`}
                    className="group flex cursor-pointer items-start gap-3 rounded-xl px-2.5 py-2.5 transition-colors hover:bg-slate-50"
                  >
                    <span className="relative mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                      <Checkbox id={`todo-${index}`} checked={item.done} readOnly className="mt-0" />
                    </span>
                    <span
                      className={`flex-1 text-[13px] leading-snug ${
                        item.done ? "text-slate-400 line-through decoration-slate-300" : "text-navy-900"
                      }`}
                    >
                      {item.label}
                    </span>
                    {item.done ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    ) : (
                      <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-200 transition-colors group-hover:text-emerald-300" />
                    )}
                  </label>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
