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
              <Plus className="mr-1.5 h-4 w-4" /> New campaign
            </Link>
          </Button>
        }
      />

      <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-white px-4 py-3 text-[13px] leading-relaxed text-slate-600 shadow-card">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
        <p>
          Campaigns only accept prospects with a current, <strong>approved</strong> email. Suppressed and unsubscribed addresses are
          always excluded, rolling daily and hourly limits are enforced, and every email includes an unsubscribe link and your
          registered postal address.
        </p>
      </div>

      {campaigns.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center">
          <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-teal-700">
            <Send className="h-5 w-5" />
          </span>
          <h2 className="text-base font-semibold text-navy-950">No campaigns yet</h2>
          <p className="mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">
            Approve at least one email in the Email Generator, connect a sender account, then create a campaign to schedule and pace
            your outreach.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button asChild size="sm">
              <Link href="/campaigns/new">Create a campaign</Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/email-generator">Review emails</Link>
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {campaigns.map((campaign) => {
            const total = campaign.stats.total || 0;
            const sentPct = total ? Math.round((campaign.stats.sent / total) * 100) : 0;
            return (
              <Card key={campaign.id} className="transition hover:border-teal-200 hover:shadow-elevated">
                <CardContent className="p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/campaigns/${campaign.id}`}
                          className="text-base font-semibold tracking-tight text-navy-950 hover:text-teal-700 hover:underline"
                        >
                          {campaign.name}
                        </Link>
                        <CampaignStatusBadge status={campaign.status} />
                        <ProviderBadge provider={campaign.emailAccount.provider} />
                      </div>
                      {campaign.description ? (
                        <p className="mt-1 line-clamp-1 text-sm text-slate-600">{campaign.description}</p>
                      ) : null}
                      <p className="mt-1 text-xs text-slate-500">
                        From <span className="font-medium text-navy-800">{campaign.emailAccount.displayName}</span> ({campaign.emailAccount.email}) · created{" "}
                        {formatRelative(campaign.createdAt)} by {campaign.createdBy?.name || "—"}
                      </p>

                      <div className="mt-3 max-w-xl">
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span>
                            {formatNumber(campaign.stats.sent)} of {formatNumber(total)} sent
                            {campaign.stats.pending > 0 ? ` · ${formatNumber(campaign.stats.pending)} queued` : ""}
                          </span>
                          <span>{sentPct}%</span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-teal-500 transition-all" style={{ width: `${Math.min(100, sentPct)}%` }} />
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                        <span><strong className="text-navy-900">{formatNumber(campaign.stats.delivered)}</strong> delivered</span>
                        <span><strong className="text-teal-700">{formatNumber(campaign.stats.replied)}</strong> replied ({formatNumber(campaign.stats.positiveReplies)} positive)</span>
                        <span><strong className="text-navy-900">{formatNumber(campaign.stats.bounced)}</strong> bounced</span>
                        <span><strong className={campaign.stats.failed > 0 ? "text-rose-700" : "text-navy-900"}>{formatNumber(campaign.stats.failed)}</strong> failed</span>
                        <span><strong className="text-navy-900">{formatNumber(campaign.stats.unsubscribed)}</strong> unsubscribed</span>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-start gap-2 text-xs text-slate-500 lg:items-end">
                      <div className="text-left lg:text-right">
                        <p>
                          Limits: <strong className="text-navy-900">{campaign.dailyLimit}/day</strong> · {campaign.hourlyLimit}/hour ·{" "}
                          {campaign.minIntervalSeconds}s interval
                        </p>
                        {campaign.nextSendAt && ["ACTIVE", "SCHEDULED", "PAUSED"].includes(campaign.status) ? (
                          <p className="mt-0.5">
                            {campaign.status === "SCHEDULED" ? "Starts" : "Next send"} {formatDateTime(campaign.nextSendAt)}
                          </p>
                        ) : null}
                        {campaign.lastSentAt ? <p className="mt-0.5">Last send {formatRelative(campaign.lastSentAt)}</p> : null}
                      </div>
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/campaigns/${campaign.id}`}>
                          Open campaign <ArrowRight className="ml-1 h-3.5 w-3.5" />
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
