import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Plus, Send, ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { listCampaigns } from "@/lib/campaigns/query";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { CampaignStatusBadge, ProviderBadge } from "@/components/status-badges";
import { Card, CardContent } from "@/components/ui/card";
import { formatDateTime, formatNumber, formatRelative } from "@/lib/format";

export const metadata: Metadata = { title: "Campaigns" };
export const dynamic = "force-dynamic";

export default async function CampaignsPage() {
  const session = await requireUser();
  const campaigns = await listCampaigns(session.user.organizationId);

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Paced outreach"
        title="Campaigns"
        description="Send approved emails only, at a conservative pace you control. Pause, resume or stop at any time — every recipient snapshot is stored for your records."
        actions={
          <Button asChild size="sm">
            <Link href="/campaigns/new">
              <Plus className="mr-1 h-3.5 w-3.5" /> New campaign
            </Link>
          </Button>
        }
      />

      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-emerald-200/60 bg-gradient-to-r from-emerald-50/90 via-white to-white px-4 py-3.5 text-[13px] leading-relaxed text-sage-600 shadow-card">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-100/80 text-emerald-700 ring-1 ring-emerald-200/70">
          <ShieldCheck className="h-4 w-4" />
        </span>
        <p className="pt-1">
          Campaigns only accept prospects with a current, <strong className="font-semibold text-navy-900">approved</strong> email.
          Suppressed and unsubscribed addresses are always excluded, rolling daily and hourly limits are enforced, and every email
          includes an unsubscribe link and your registered postal address.
        </p>
      </div>

      {campaigns.length === 0 ? (
        <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed border-sage-300/80 bg-white/70 px-6 py-16 text-center">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-20 left-1/2 h-52 w-52 -translate-x-1/2 rounded-full bg-emerald-400/10 blur-3xl"
          />
          <span className="relative mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-50 to-emerald-100/70 text-emerald-700 ring-1 ring-emerald-200/60">
            <Send className="h-6 w-6" />
          </span>
          <h2 className="relative text-[17px] font-semibold tracking-[-0.015em] text-navy-950">No campaigns yet</h2>
          <p className="relative mt-1.5 max-w-md text-sm leading-relaxed text-sage-500">
            Approve at least one email in the Email Generator, connect a sender account, then create a campaign to schedule and pace
            your outreach.
          </p>
          <div className="relative mt-5 flex flex-wrap justify-center gap-2">
            <Button asChild size="sm">
              <Link href="/campaigns/new">Create a campaign</Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/email-generator">Review emails</Link>
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {campaigns.map((campaign) => {
            const total = campaign.stats.total || 0;
            const sentPct = total ? Math.round((campaign.stats.sent / total) * 100) : 0;
            return (
              <Card
                key={campaign.id}
                className="group overflow-hidden transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-300/70 hover:shadow-elevated"
              >
                <div
                  aria-hidden
                  className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-emerald-500 via-emerald-400 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                />
                <CardContent className="p-5 sm:p-6">
                  <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/campaigns/${campaign.id}`}
                          className="text-[16px] font-semibold tracking-[-0.015em] text-navy-950 transition-colors hover:text-emerald-700"
                        >
                          {campaign.name}
                        </Link>
                        <CampaignStatusBadge status={campaign.status} />
                        <ProviderBadge provider={campaign.emailAccount.provider} />
                      </div>
                      {campaign.description ? (
                        <p className="mt-1 line-clamp-1 text-sm text-sage-600">{campaign.description}</p>
                      ) : null}
                      <p className="mt-1.5 text-xs text-sage-500">
                        From <span className="font-medium text-navy-800">{campaign.emailAccount.displayName}</span> (
                        {campaign.emailAccount.email}) · created {formatRelative(campaign.createdAt)} by{" "}
                        {campaign.createdBy?.name || "—"}
                      </p>

                      <div className="mt-4 max-w-xl">
                        <div className="flex items-center justify-between text-[11px] font-medium text-sage-500">
                          <span>
                            {formatNumber(campaign.stats.sent)} of {formatNumber(total)} sent
                            {campaign.stats.pending > 0
                              ? ` · ${formatNumber(campaign.stats.pending)} queued`
                              : ""}
                          </span>
                          <span className="tabular-nums text-navy-900">{sentPct}%</span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-sage-100">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all duration-500"
                            style={{ width: `${Math.min(100, sentPct)}%` }}
                          />
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap gap-1.5 text-[11px]">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-50 px-2.5 py-1 text-sage-600 ring-1 ring-sage-200/70">
                          <strong className="font-semibold text-navy-900">{formatNumber(campaign.stats.delivered)}</strong> delivered
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-800 ring-1 ring-emerald-200/60">
                          <strong className="font-semibold">{formatNumber(campaign.stats.replied)}</strong> replied (
                          {formatNumber(campaign.stats.positiveReplies)} positive)
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-amber-800 ring-1 ring-amber-200/60">
                          <strong className="font-semibold">{formatNumber(campaign.stats.bounced)}</strong> bounced
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 ring-1 ${
                            campaign.stats.failed > 0
                              ? "bg-rose-50 text-rose-700 ring-rose-200/60"
                              : "bg-sage-50 text-sage-600 ring-sage-200/70"
                          }`}
                        >
                          <strong className="font-semibold">{formatNumber(campaign.stats.failed)}</strong> failed
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-50 px-2.5 py-1 text-sage-600 ring-1 ring-sage-200/70">
                          <strong className="font-semibold text-navy-900">{formatNumber(campaign.stats.unsubscribed)}</strong>{" "}
                          unsubscribed
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-start gap-3 text-xs text-sage-500 lg:items-end">
                      <div className="rounded-xl border border-sage-200/80 bg-sage-50/70 px-3 py-2 text-left lg:text-right">
                        <p>
                          Limits: <strong className="font-semibold text-navy-900">{campaign.dailyLimit}/day</strong> ·{" "}
                          {campaign.hourlyLimit}/hour · {campaign.minIntervalSeconds}s interval
                        </p>
                        {campaign.nextSendAt && ["ACTIVE", "SCHEDULED", "PAUSED"].includes(campaign.status) ? (
                          <p className="mt-0.5">
                            {campaign.status === "SCHEDULED" ? "Starts" : "Next send"}{" "}
                            <span className="font-medium text-navy-800">{formatDateTime(campaign.nextSendAt)}</span>
                          </p>
                        ) : null}
                        {campaign.lastSentAt ? (
                          <p className="mt-0.5">Last send {formatRelative(campaign.lastSentAt)}</p>
                        ) : null}
                      </div>
                      <Button asChild variant="outline" size="sm" className="group/btn">
                        <Link href={`/campaigns/${campaign.id}`}>
                          Open campaign{" "}
                          <ArrowRight className="ml-1 h-3.5 w-3.5 transition-transform group-hover/btn:translate-x-0.5" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
