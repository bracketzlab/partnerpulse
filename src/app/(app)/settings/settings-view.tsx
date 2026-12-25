"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  KeyRound,
  ShieldCheck,
  Sparkles,
  UserRound,
  Webhook,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { EMAIL_STYLES } from "@/lib/constants";
import { apiFetch, errorMessage, patchJson } from "@/lib/client-api";
import { formatDateTime } from "@/lib/format";
import { isAdminRole, roleLabel, type AppRole } from "@/lib/roles";
import { SuppressionsPanel } from "./suppressions-panel";

interface Profile {
  name: string;
  title: string;
  email: string;
  role: AppRole;
}

interface Organization {
  id: string;
  name: string;
  slug: string;
  senderCompanyName: string;
  complianceAddress: string;
  supportEmail: string;
  website: string | null;
  defaultStyle: string;
  timezone: string;
  aiModel: string | null;
  calendarLink: string | null;
  createdAt: string;
  updatedAt: string;
}

interface Capabilities {
  gmailOAuth: boolean;
  resendWebhook: boolean;
  aiProvider: string;
  aiModel: string;
  openAiConfigured: boolean;
  workerCronConfigured: boolean;
}

interface Metrics {
  suppressionCount: number;
  unsubscribeCount: number;
  queue: { pending: number; processing: number; failed: number; completed: number };
}

interface SettingsPayload {
  profile: Profile;
  organization: Organization | null;
  metrics: Metrics;
  capabilities: Capabilities;
}

const TIMEZONES = [
  "Australia/Sydney",
  "Australia/Melbourne",
  "Australia/Brisbane",
  "Australia/Adelaide",
  "Australia/Perth",
  "Pacific/Auckland",
  "Asia/Singapore",
  "Asia/Kolkata",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "UTC",
];

function CapabilityRow({ label, ok, detail }: { label: string; ok: boolean; detail: string }) {
  return (
    <li className="flex items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-navy-900">{label}</p>
        <p className="mt-0.5 break-words text-xs leading-relaxed text-sage-500">{detail}</p>
      </div>
      {ok ? (
        <Badge variant="success" className="shrink-0">
          Ready
        </Badge>
      ) : (
        <Badge variant="warning" className="shrink-0">
          Not configured
        </Badge>
      )}
    </li>
  );
}

export function SettingsView({ role }: { role: AppRole }) {
  const isAdmin = isAdminRole(role);
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Profile form
  const [profileName, setProfileName] = useState("");
  const [profileTitle, setProfileTitle] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Organization form
  const [orgName, setOrgName] = useState("");
  const [senderCompanyName, setSenderCompanyName] = useState("");
  const [complianceAddress, setComplianceAddress] = useState("");
  const [supportEmail, setSupportEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [defaultStyle, setDefaultStyle] = useState("PROFESSIONAL_DIRECT");
  const [timezone, setTimezone] = useState("Australia/Sydney");
  const [calendarLink, setCalendarLink] = useState("");
  const [savingOrg, setSavingOrg] = useState(false);
  const [orgError, setOrgError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const payload = await apiFetch<SettingsPayload>("/api/settings");
      setData(payload);
      setProfileName(payload.profile.name);
      setProfileTitle(payload.profile.title);
      if (payload.organization) {
        const org = payload.organization;
        setOrgName(org.name);
        setSenderCompanyName(org.senderCompanyName);
        setComplianceAddress(org.complianceAddress);
        setSupportEmail(org.supportEmail);
        setWebsite(org.website || "");
        setDefaultStyle(org.defaultStyle);
        setTimezone(org.timezone);
        setCalendarLink(org.calendarLink || "");
      }
    } catch (error) {
      setLoadError(errorMessage(error, "Could not load settings."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    if (!profileName.trim() || !profileTitle.trim()) {
      toast.error("Name and title are required.");
      return;
    }
    setSavingProfile(true);
    try {
      await patchJson("/api/settings", { profile: { name: profileName.trim(), title: profileTitle.trim() } });
      toast.success("Profile updated.");
      await load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not save your profile."));
    } finally {
      setSavingProfile(false);
    }
  }

  async function saveOrganization(event: React.FormEvent) {
    event.preventDefault();
    if (!isAdmin) return;
    setOrgError(null);
    if (!profileName.trim() || !profileTitle.trim()) {
      setOrgError("Save your profile name and title before updating the organization.");
      return;
    }
    if (!orgName.trim() || !senderCompanyName.trim()) {
      setOrgError("Organization name and sender company name are required.");
      return;
    }
    if (complianceAddress.trim().length < 10) {
      setOrgError("Add a complete registered postal address — it is required in the footer of every marketing email.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(supportEmail.trim())) {
      setOrgError("Enter a valid support email address.");
      return;
    }
    for (const [label, value] of [
      ["Website", website.trim()],
      ["Calendar link", calendarLink.trim()],
    ] as const) {
      if (value && !/^https?:\/\//i.test(value)) {
        setOrgError(`${label} must start with http:// or https://.`);
        return;
      }
    }
    setSavingOrg(true);
    try {
      await patchJson("/api/settings", {
        profile: { name: profileName.trim(), title: profileTitle.trim() },
        organization: {
          orgName: orgName.trim(),
          senderCompanyName: senderCompanyName.trim(),
          complianceAddress: complianceAddress.trim(),
          supportEmail: supportEmail.trim().toLowerCase(),
          website: website.trim() || null,
          defaultStyle,
          timezone,
          calendarLink: calendarLink.trim() || null,
        },
      });
      toast.success("Organization and compliance settings saved.");
      await load();
    } catch (error) {
      setOrgError(errorMessage(error, "Could not save organization settings."));
    } finally {
      setSavingOrg(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-5">
        {[0, 1, 2].map((item) => (
          <div key={item} className="h-48 animate-pulse rounded-2xl border border-sage-200/80 bg-white shadow-card" />
        ))}
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-rose-200/80 bg-rose-50/80 p-4 text-sm text-rose-800 sm:flex-row sm:items-center sm:justify-between">
        <span>{loadError || "Could not load settings."}</span>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          Try again
        </Button>
      </div>
    );
  }

  const { profile, organization, metrics, capabilities } = data;
  const zoneOptions = Array.from(new Set([timezone, ...TIMEZONES]));
  const complianceOk = complianceAddress.trim().length >= 10 && !/not configure|please configure/i.test(complianceAddress);

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100"><UserRound className="h-3.5 w-3.5" /></span> Your profile
            </CardTitle>
            <CardDescription>Shown beside your review decisions, campaigns and activity in the audit trail.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveProfile} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="profile-name">Name *</Label>
                  <Input id="profile-name" value={profileName} onChange={(event) => setProfileName(event.target.value)} maxLength={120} required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="profile-title">Title *</Label>
                  <Input id="profile-title" value={profileTitle} onChange={(event) => setProfileTitle(event.target.value)} maxLength={120} required />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sage-200/60 bg-sage-50/70 px-3 py-2.5 text-xs text-sage-600">
                <span>
                  Sign-in email: <strong className="text-navy-900">{profile.email}</strong>
                </span>
                <Badge variant={isAdminRole(profile.role) ? "info" : "outline"}>{roleLabel(profile.role)}</Badge>
              </div>
              <div className="flex justify-end">
                <Button type="submit" size="sm" loading={savingProfile}>
                  Save profile
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100"><Sparkles className="h-3.5 w-3.5" /></span> Integrations &amp; background jobs
            </CardTitle>
            <CardDescription>Read-only status of server configuration. Change values in environment variables and redeploy.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-sage-100/80">
              <CapabilityRow
                label="AI research & draft generation"
                ok={capabilities.aiProvider === "mock" || capabilities.openAiConfigured}
                detail={
                  capabilities.aiProvider === "mock"
                    ? "AI_PROVIDER=mock — deterministic extractive demo provider (no generative API calls, requires verifiable website evidence)."
                    : capabilities.openAiConfigured
                      ? `OpenAI Responses API enabled · model ${capabilities.aiModel}. Check provider status in AI Research.`
                      : `AI_PROVIDER=openai but OPENAI_API_KEY is missing — research and draft generation will fail until configured.`
                }
              />
              <CapabilityRow
                label="Gmail OAuth"
                ok={capabilities.gmailOAuth}
                detail="Needs GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_OAUTH_REDIRECT_URI pointing to /api/email-accounts/gmail/callback. Connect accounts in Email Accounts."
              />
              <CapabilityRow
                label="Resend webhooks"
                ok={capabilities.resendWebhook}
                detail="Needs RESEND_WEBHOOK_SECRET (Svix signing secret). Webhook URL: /api/webhooks/resend. Delivery, bounce and complaint events are recorded; opens ignored."
              />
              <CapabilityRow
                label="Background worker"
                ok={metrics.queue.pending === 0 || capabilities.workerCronConfigured}
                detail="Run `npm run worker` alongside the app, or call /api/worker/tick every minute with CRON_SECRET configured (Vercel Cron or similar). Processes research, drafts, sending and Gmail sync."
              />
            </ul>
            <Separator className="my-3" />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: "Pending", value: metrics.queue.pending, tone: "text-navy-950" },
                { label: "Processing", value: metrics.queue.processing, tone: "text-sky-700" },
                { label: "Failed", value: metrics.queue.failed, tone: metrics.queue.failed > 0 ? "text-rose-700" : "text-navy-950" },
                { label: "Completed", value: metrics.queue.completed, tone: "text-emerald-700" },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-sage-200/60 bg-gradient-to-b from-sage-50/90 to-white px-3 py-2.5">
                  <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-sage-400">
                    {item.label === "Pending" ? <Clock className="h-3 w-3" /> : null}
                    {item.label}
                  </p>
                  <p className={`mt-0.5 text-lg font-semibold tabular-nums tracking-tight ${item.tone}`}>{item.value}</p>
                </div>
              ))}
            </div>
            {metrics.queue.failed > 0 ? (
              <p className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                Some background jobs failed. Open the related prospect or draft to retry research or generation, and check server logs / worker
                output for details.
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100"><ShieldCheck className="h-3.5 w-3.5" /></span> Sender identity, compliance &amp; defaults
          </CardTitle>
          <CardDescription>
            {isAdmin
              ? "These values are appended to every outbound email footer, along with a one-click unsubscribe link, and used as defaults for new emails."
              : "Only an administrator can change organization and compliance settings."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!complianceOk ? (
            <div className="mb-4 flex items-start gap-2 rounded-2xl border border-amber-200/80 bg-gradient-to-r from-amber-50/90 via-amber-50/60 to-white px-4 py-3 text-[13px] leading-relaxed text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                A registered postal address has not been configured. Campaigns cannot be started or resumed until one is saved here —
                this keeps every marketing email compliant.
              </span>
            </div>
          ) : null}
          <form onSubmit={saveOrganization} className="space-y-4">
            <fieldset disabled={!isAdmin || savingOrg} className="space-y-4 disabled:opacity-80">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="org-name">Organization name *</Label>
                  <Input id="org-name" value={orgName} onChange={(event) => setOrgName(event.target.value)} maxLength={160} required />
                  <p className="text-[11px] text-sage-400">Internal workspace name. Slug: {organization?.slug}</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="org-sender-company">Sender company name *</Label>
                  <Input
                    id="org-sender-company"
                    value={senderCompanyName}
                    onChange={(event) => setSenderCompanyName(event.target.value)}
                    maxLength={120}
                    required
                  />
                  <p className="text-[11px] text-sage-400">Appears in the compliance footer of every email.</p>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="org-address">Registered postal address *</Label>
                <Textarea
                  id="org-address"
                  value={complianceAddress}
                  onChange={(event) => setComplianceAddress(event.target.value)}
                  rows={2}
                  maxLength={500}
                  placeholder="Company legal name, street address, city, state/postcode, country"
                  required
                />
                <p className="text-[11px] text-sage-400">
                  Required by anti-spam law in most markets (e.g. CAN-SPAM, GDPR/PECR, Australian Spam Act). Included in every email footer.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="org-support-email">Support / reply email *</Label>
                  <Input
                    id="org-support-email"
                    type="email"
                    value={supportEmail}
                    onChange={(event) => setSupportEmail(event.target.value)}
                    maxLength={254}
                    required
                  />
                  <p className="text-[11px] text-sage-400">Shown in the footer so recipients can contact a real inbox.</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="org-website">Website</Label>
                  <Input
                    id="org-website"
                    value={website}
                    onChange={(event) => setWebsite(event.target.value)}
                    placeholder="https://bracketzlab.com"
                    maxLength={500}
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="org-style">Default email tone</Label>
                  <select
                    id="org-style"
                    value={defaultStyle}
                    onChange={(event) => setDefaultStyle(event.target.value)}
                    className="h-9 w-full rounded-xl border border-sage-200 bg-white px-3.5 text-sm text-navy-950 shadow-[inset_0_1px_2px_rgba(10,22,38,0.03)] transition hover:border-sage-300 focus-visible:border-emerald-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/10"
                  >
                    {EMAIL_STYLES.map((style) => (
                      <option key={style.value} value={style.value}>
                        {style.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="org-timezone">Timezone</Label>
                  <select
                    id="org-timezone"
                    value={timezone}
                    onChange={(event) => setTimezone(event.target.value)}
                    className="h-9 w-full rounded-xl border border-sage-200 bg-white px-3.5 text-sm text-navy-950 shadow-[inset_0_1px_2px_rgba(10,22,38,0.03)] transition hover:border-sage-300 focus-visible:border-emerald-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/10"
                  >
                    {zoneOptions.map((zone) => (
                      <option key={zone} value={zone}>
                        {zone}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-sage-400">Used when displaying and scheduling campaign times.</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="org-calendar">Calendar link</Label>
                  <Input
                    id="org-calendar"
                    value={calendarLink}
                    onChange={(event) => setCalendarLink(event.target.value)}
                    placeholder="https://cal.com/…"
                    maxLength={500}
                  />
                </div>
              </div>
            </fieldset>
            {organization?.updatedAt ? (
              <p className="flex items-center gap-1.5 text-[11px] text-sage-400">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Last updated {formatDateTime(organization.updatedAt)}
              </p>
            ) : null}
            {orgError ? (
              <p role="alert" className="rounded-xl border border-rose-200/80 bg-rose-50/80 px-3 py-2 text-xs text-rose-800">
                {orgError}
              </p>
            ) : null}
            {isAdmin ? (
              <div className="flex justify-end">
                <Button type="submit" size="sm" loading={savingOrg}>
                  <KeyRound className="mr-1.5 h-3.5 w-3.5" /> Save organization settings
                </Button>
              </div>
            ) : (
              <p className="flex items-center gap-1.5 text-xs text-sage-500">
                <Webhook className="h-3.5 w-3.5 text-sage-400" /> Ask an administrator to edit organization and compliance details.
              </p>
            )}
          </form>
        </CardContent>
      </Card>

      <SuppressionsPanel initialCounts={{ suppressionCount: metrics.suppressionCount, unsubscribeCount: metrics.unsubscribeCount }} />
    </div>
  );
}
