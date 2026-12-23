import type { Metadata } from "next";
import Link from "next/link";
import {
  Plus,
  TriangleAlert,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { getAnalytics } from "@/lib/analytics";
import { listCampaigns } from "@/lib/campaigns/query";
import { isComplianceAddressConfigured } from "@/lib/email/send";
import { ensureSmtpAccountForOrganization } from "@/lib/email/accounts";
import { isGmailConfigured } from "@/lib/email/gmail";
import { formatDateTime, formatNumber } from "@/lib/format";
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
    <Card className="relative overflow-hidden transition-all hover:shadow-sm border-slate-200">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-slate-600">{label}</CardTitle>
        <Link
          href={href}
          className="text-sm font-medium text-teal-600 hover:text-teal-700 hover:underline"
        >
          {linkText}
        </Link>
      </CardHeader>
      <CardContent>
        <div className="text-3xl font-bold text-slate-900">{value}</div>
        {change && (
          <p className="mt-1 text-xs text-slate-500">{change}</p>
        )}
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
  const currentMonth = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const currentDay = now.getDate();

  return (
    <div className="animate-fade-up max-w-7xl">
      {!complianceConfigured ? (
        <div className="mb-6 flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="text-sm font-semibold text-amber-900">Complete your settings before sending</p>
              <p className="mt-0.5 text-xs leading-relaxed text-amber-700">
                Configure your sender information and compliance settings to start sending campaigns.
              </p>
            </div>
          </div>
          <Button asChild size="sm" variant="outline" className="shrink-0 border-amber-300 bg-white text-amber-900 hover:bg-amber-50">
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
          <Card className="border-slate-200">
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="text-slate-900">Form</CardTitle>
                <CardDescription className="mt-1.5 text-slate-500">
                  +{reviewQueue.length} completed in the last 24 hours
                </CardDescription>
              </div>
              <Link
                href="/email-generator"
                className="text-sm font-medium text-teal-600 hover:text-teal-700 hover:underline"
              >
                Open
              </Link>
            </CardHeader>
            <CardContent>
              <div className="text-4xl font-bold text-slate-900">{formatNumber(analytics.funnel.generated)}</div>
            </CardContent>
          </Card>

          {/* Create Content Card */}
          <Card className="border-teal-500 bg-teal-500 text-white">
            <CardHeader>
              <CardTitle className="text-white">Create content</CardTitle>
              <CardDescription className="text-teal-50">
                Let's create new content right now
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="outline" className="bg-white text-teal-700 hover:bg-teal-50 hover:text-teal-800 border-0">
                <Link href="/campaigns/new">
                  <Plus className="mr-2 h-4 w-4" />
                  Create content
                </Link>
              </Button>
            </CardContent>
          </Card>

          {/* New Files */}
          <Card className="border-slate-200">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
              <CardTitle className="text-slate-900">New files</CardTitle>
              <Link
                href="/prospects"
                className="text-sm font-medium text-teal-600 hover:text-teal-700 hover:underline"
              >
                Open all
              </Link>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2 text-xs font-medium text-slate-500 uppercase">
                  <span className="flex-1">Name</span>
                  <span className="w-24 text-center">Source</span>
                  <span className="w-24 text-right">Date</span>
                </div>
                {reviewQueue.slice(0, 8).length > 0 ? (
                  reviewQueue.slice(0, 8).map((draft) => (
                    <div key={draft.id} className="flex items-center justify-between py-2 text-sm hover:bg-slate-50 rounded px-2 -mx-2 transition-colors">
                      <Link href={`/prospects/${draft.prospect.id}`} className="flex-1 truncate font-medium text-slate-900 hover:text-teal-600">
                        {draft.prospect.companyName}
                      </Link>
                      <span className="w-24 text-center text-slate-600 text-xs">
                        {draft.prospect.status === "RESEARCHED" ? "Saved" : "Upload"}
                      </span>
                      <span className="w-24 text-right text-slate-500 text-xs">
                        {formatDateTime(draft.createdAt).split(' ')[0]}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="py-4 text-center text-sm text-slate-500">No files yet</p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column */}
        <div className="space-y-6">
          {/* Calendar */}
          <Card className="border-slate-200">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-slate-900">Calendar</CardTitle>
              </div>
              <CardDescription className="mt-1 text-slate-500">
                {currentMonth.toUpperCase()}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-7 gap-2 text-center">
                {['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'].map((day) => (
                  <div key={day} className="text-xs font-medium text-slate-500 pb-2">
                    {day}
                  </div>
                ))}
                {Array.from({ length: 35 }, (_, i) => {
                  const dayNum = i - new Date(now.getFullYear(), now.getMonth(), 1).getDay() + 1;
                  const isCurrentMonth = dayNum > 0 && dayNum <= new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
                  const isToday = dayNum === currentDay && isCurrentMonth;
                  
                  return (
                    <div
                      key={i}
                      className={`aspect-square flex items-center justify-center rounded-lg text-sm ${
                        isToday
                          ? 'bg-teal-500 text-white font-semibold'
                          : isCurrentMonth
                          ? 'text-slate-900 hover:bg-slate-100 cursor-pointer'
                          : 'text-slate-300'
                      }`}
                    >
                      {isCurrentMonth ? dayNum : ''}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* To do list */}
          <Card className="border-slate-200">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
              <CardTitle className="text-slate-900">To do list</CardTitle>
              <Link
                href="/prospects"
                className="text-sm font-medium text-teal-600 hover:text-teal-700 hover:underline"
              >
                Add more
              </Link>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {checklist.map((item, index) => (
                  <div key={index} className="flex items-start gap-3">
                    <Checkbox
                      id={`todo-${index}`}
                      checked={item.done}
                      className="mt-0.5"
                    />
                    <label
                      htmlFor={`todo-${index}`}
                      className={`flex-1 text-sm cursor-pointer ${
                        item.done ? 'text-slate-400 line-through' : 'text-slate-900'
                      }`}
                    >
                      {item.label}
                    </label>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
