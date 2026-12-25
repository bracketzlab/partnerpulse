"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  EyeOff,
  FileSpreadsheet,
  Globe,
  PenLine,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const SCENE_DURATION = 4800;

const HERO_SCENES: Array<{ id: string; label: string; icon: LucideIcon; windowTitle: string }> = [
  { id: "research", label: "Research", icon: Sparkles, windowTitle: "Prospect research" },
  { id: "review", label: "Review", icon: PenLine, windowTitle: "Email Generator · Draft v2" },
  { id: "send", label: "Send", icon: Send, windowTitle: "Campaign delivery" },
];

const RESEARCH_CLAIMS = [
  { text: "Three distribution hubs across Victoria", confidence: 92 },
  { text: "Warehouse coordination is a stated priority", confidence: 84 },
  { text: "Team page lists an operations lead", confidence: 78 },
];

const SENT_RECIPIENTS = [
  { name: "Atlas Logistics", initial: "A", status: "Delivered", done: true },
  { name: "Northwind Supply Co.", initial: "N", status: "Delivered", done: true },
  { name: "Beacon Freight Group", initial: "B", status: "Sent", done: true },
  { name: "Harborline Partners", initial: "H", status: "Queued", done: false },
];

export function HeroProductShowcase() {
  const [scene, setScene] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (paused) return;
    const timer = window.setInterval(() => {
      setScene((current) => (current + 1) % HERO_SCENES.length);
    }, SCENE_DURATION);
    return () => window.clearInterval(timer);
  }, [paused, scene]);

  const activeScene = HERO_SCENES[scene];

  return (
    <div
      role="group"
      aria-label="Animated Evidraft product preview cycling through research, review and sending"
      className="relative mx-auto min-w-0 w-full max-w-[540px] animate-fade-up"
      style={{ animationDelay: "220ms" }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div aria-hidden className="pointer-events-none absolute -inset-8 rounded-[40px] bg-emerald-400/10 blur-3xl" />

      <div className="animate-float-slow">
        <div
          data-tilt
          className="tilt-card relative rounded-3xl border border-sage-200/80 bg-white/85 p-2.5 shadow-elevated backdrop-blur-xl"
        >
          <div className="overflow-hidden rounded-2xl border border-sage-200/70 bg-white">
            {/* Window chrome */}
            <div className="flex items-center justify-between gap-3 border-b border-sage-100 bg-sage-50/70 px-4 py-3">
              <div className="flex items-center gap-1.5" aria-hidden>
                <span className="h-2.5 w-2.5 rounded-full bg-rose-300" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
              </div>
              <p className="truncate text-[11px] font-medium text-sage-500">{activeScene.windowTitle}</p>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.08em] text-emerald-700">
                <span className="animate-pulse-soft h-1.5 w-1.5 rounded-full bg-emerald-500" /> Live
              </span>
            </div>

            {/* Scene tabs */}
            <div className="flex items-center gap-1 border-b border-sage-100 bg-white px-3 py-2" role="tablist" aria-label="Product stages">
              {HERO_SCENES.map((item, index) => {
                const Icon = item.icon;
                const active = scene === index;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Show ${item.label.toLowerCase()} preview`}
                    onClick={() => setScene(index)}
                    onMouseDown={(event) => event.preventDefault()}
                    className={cn(
                      "relative inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 overflow-hidden rounded-lg px-2 py-1.5 text-[10.5px] font-semibold transition-colors",
                      active
                        ? "bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200/80"
                        : "text-sage-400 hover:bg-sage-50 hover:text-sage-600",
                    )}
                  >
                    <Icon className="h-3 w-3" aria-hidden />
                    {item.label}
                    {active ? (
                      <span
                        key={`progress-${scene}`}
                        aria-hidden
                        className="animate-scene-progress absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-emerald-500"
                        style={{ animationPlayState: paused ? "paused" : "running" }}
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="min-h-[420px] p-4 sm:min-h-[430px] sm:p-5">
              {scene === 0 ? <ResearchScene /> : null}
              {scene === 1 ? <ReviewScene /> : null}
              {scene === 2 ? <SendScene /> : null}
            </div>
          </div>
        </div>
      </div>

      {/* Floating product status cards */}
      <div className="animate-float-card absolute -bottom-10 -left-3 hidden items-center gap-2.5 rounded-2xl border border-sage-200/80 bg-white/95 px-3.5 py-2.5 shadow-elevated backdrop-blur sm:flex lg:-left-6">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/70">
          <BadgeCheck className="h-4 w-4" />
        </span>
        <div className="leading-tight">
          <p className="text-[11px] font-semibold text-navy-950">Human-approved</p>
          <p className="text-[10px] text-sage-500">0 emails auto-sent</p>
        </div>
      </div>

      <div className="animate-float-card-delayed absolute -right-3 -top-12 hidden items-center gap-2.5 rounded-2xl border border-sage-200/80 bg-white/95 px-3.5 py-2.5 shadow-elevated backdrop-blur sm:flex lg:-right-6">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-200/70">
          <ShieldCheck className="h-4 w-4" />
        </span>
        <div className="leading-tight">
          <p className="text-[11px] font-semibold text-navy-950">Campaign pacing</p>
          <p className="text-[10px] text-sage-500">40/day · 10/hour · 45s interval</p>
        </div>
      </div>
    </div>
  );
}

function ResearchScene() {
  return (
    <div key="research" className="flex h-full flex-col gap-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-navy-950">Atlas Logistics</p>
          <p className="truncate text-[11px] text-sage-500">atlaslogistics.example · Logistics · Priority high</p>
        </div>
        <span className="shrink-0 rounded-full border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
          4 cited claims
        </span>
      </div>

      <div className="relative overflow-hidden rounded-xl border border-sage-200/80 bg-sage-50/70 p-3.5">
        <div className="flex items-center gap-2 text-[11px] font-medium text-sage-600">
          <Globe className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          <span className="truncate">Fetching public pages · atlaslogistics.example</span>
          <span className="ml-auto shrink-0 text-[10px] font-semibold text-emerald-700">2 / 2</span>
        </div>
        <div className="mt-3 space-y-2" aria-hidden>
          <div className="h-1.5 w-[86%] rounded-full bg-sage-200/80" />
          <div className="h-1.5 w-[64%] rounded-full bg-sage-200/60" />
          <div className="h-1.5 w-[74%] rounded-full bg-sage-200/60" />
        </div>
        <div
          aria-hidden
          className="animate-scan pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-transparent via-emerald-400/25 to-transparent"
        />
      </div>

      <div className="space-y-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-sage-400">Grounded claims</p>
        {RESEARCH_CLAIMS.map((claim, index) => (
          <div
            key={claim.text}
            className="animate-rise flex items-center gap-2 rounded-lg border border-sage-200/80 bg-white px-3 py-2 shadow-[0_1px_2px_rgba(10,22,38,0.03)]"
            style={{ animationDelay: `${0.18 + index * 0.16}s` }}
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            <span className="min-w-0 flex-1 truncate text-[11px] text-sage-600">{claim.text}</span>
            <span className="shrink-0 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200/70">
              {claim.confidence}%
            </span>
          </div>
        ))}
      </div>

      <div className="mt-auto">
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="text-sage-500">Research confidence</span>
          <span className="font-semibold text-emerald-700">86%</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-sage-100">
          <div className="animate-fill-x h-full w-[86%] rounded-full bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-400" />
        </div>
      </div>
    </div>
  );
}

function ReviewScene() {
  return (
    <div key="review" className="flex h-full flex-col gap-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-navy-950">Atlas Logistics</p>
          <p className="truncate text-[11px] text-sage-500">Logistics · Prospect · Priority high</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
          <span className="animate-pulse-soft h-1.5 w-1.5 rounded-full bg-amber-500" /> Needs review
        </span>
      </div>

      <div className="rounded-xl border border-sage-200/80 bg-sage-50/70 p-3.5">
        <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-sage-400">Subject</p>
        <p className="mt-0.5 text-[12.5px] font-medium text-navy-950">
          A question about your three distribution hubs
        </p>
        <div className="my-2.5 h-px bg-sage-200/70" />
        <p className="text-[11.5px] leading-relaxed text-sage-600">Hello Atlas Logistics Team,</p>
        <p className="mt-1 text-[11.5px] leading-relaxed text-sage-600">
          While reviewing your website, we noticed you operate three distribution hubs across Victoria. We partner with
          logistics teams to streamline warehouse coordination — would a short conversation be useful?
          <span className="animate-caret ml-0.5 inline-block h-3 w-px translate-y-0.5 bg-emerald-600" aria-hidden />
        </p>
      </div>

      <div className="space-y-2">
        <div className="flex items-center gap-2 rounded-lg border border-sage-200/80 bg-white px-3 py-2 shadow-[0_1px_2px_rgba(10,22,38,0.03)]">
          <Globe className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          <span className="truncate text-[11px] text-sage-600">atlaslogistics.example/about</span>
          <span className="ml-auto shrink-0 text-[10px] font-semibold text-emerald-700">92%</span>
        </div>
        <div className="flex items-start gap-2 rounded-lg border border-amber-200/80 bg-amber-50/80 px-3 py-2 text-[10.5px] leading-relaxed text-amber-800">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" />
          Missing verified contact name — greeting uses the company team instead.
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="text-sage-500">Everything below is visible before sending</span>
          <span className="font-semibold text-emerald-700">86%</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-sage-100">
          <div className="animate-fill-x h-full w-[86%] rounded-full bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-400" />
        </div>
      </div>

      <div className="mt-auto flex items-center gap-2">
        <span className="relative inline-flex h-9 flex-1 items-center justify-center gap-1.5 overflow-hidden rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-600 px-3 text-[12px] font-semibold text-white shadow-[0_1px_2px_rgba(5,46,38,0.25),0_10px_22px_-10px_rgba(16,185,129,0.6),inset_0_1px_0_rgba(255,255,255,0.22)]">
          <span className="animate-shine absolute inset-y-0 left-0 w-1/3 bg-white/25 blur-[2px]" aria-hidden />
          <Check className="relative h-3.5 w-3.5" /> Approve draft
        </span>
        <span className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-sage-200 bg-white px-3 text-[12px] font-medium text-sage-700 shadow-sm">
          <RefreshCw className="h-3 w-3" /> Regenerate
        </span>
      </div>
    </div>
  );
}

function SendScene() {
  return (
    <div key="send" className="flex h-full flex-col gap-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-navy-950">Q1 logistics outreach</p>
          <p className="truncate text-[11px] text-sage-500">Gmail sender · Paced sequence</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
          <span className="animate-pulse-soft h-1.5 w-1.5 rounded-full bg-emerald-500" /> Sending
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {[
          { label: "Today", value: "18", sub: "of 40" },
          { label: "This hour", value: "4", sub: "of 10" },
          { label: "Interval", value: "45s", sub: "minimum" },
        ].map((item) => (
          <div key={item.label} className="rounded-lg border border-sage-200/80 bg-sage-50/60 px-2.5 py-2">
            <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-sage-400">{item.label}</p>
            <p className="mt-1 text-[15px] font-semibold leading-none tabular-nums tracking-[-0.02em] text-navy-950">
              {item.value} <span className="text-[9px] font-medium text-sage-400">{item.sub}</span>
            </p>
          </div>
        ))}
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between text-[10.5px]">
          <span className="text-sage-500">Daily pacing cap</span>
          <span className="font-semibold text-emerald-700">18 / 40</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-sage-100">
          <div className="animate-fill-x h-full w-[45%] rounded-full bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-400" />
        </div>
      </div>

      <div className="space-y-1.5">
        {SENT_RECIPIENTS.map((recipient, index) => (
          <div
            key={recipient.name}
            className="animate-rise flex items-center gap-2 rounded-lg border border-sage-200/80 bg-white px-2.5 py-2"
            style={{ animationDelay: `${0.15 + index * 0.16}s` }}
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-teal-50 to-emerald-50 text-[9px] font-bold text-teal-700 ring-1 ring-inset ring-teal-100">
              {recipient.initial}
            </span>
            <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-navy-900">{recipient.name}</span>
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-semibold",
                recipient.done
                  ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/70"
                  : "bg-sage-50 text-sage-500 ring-1 ring-inset ring-sage-200/80",
              )}
            >
              {recipient.done ? <CheckCircle2 className="h-2.5 w-2.5" /> : <Clock className="h-2.5 w-2.5" />}
              {recipient.status}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-auto flex items-center justify-between gap-3 rounded-xl border border-sage-200/80 bg-sage-50/60 px-3 py-2">
        <span className="inline-flex items-center gap-1.5 text-[10.5px] font-medium text-sage-500">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          Suppression re-checked before send
        </span>
        <span className="shrink-0 text-[10px] font-semibold tabular-nums text-emerald-700">18 sent · 1 reply</span>
      </div>
    </div>
  );
}

function smoothPath(points: Array<[number, number]>) {
  if (points.length === 0) return "";
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let index = 1; index < points.length; index += 1) {
    const [x0, y0] = points[index - 1];
    const [x1, y1] = points[index];
    const midX = (x0 + x1) / 2;
    d += ` C ${midX} ${y0}, ${midX} ${y1}, ${x1} ${y1}`;
  }
  return d;
}

const ANALYTICS_BARS = [
  { x: 48, height: 34, value: 6 },
  { x: 103, height: 50, value: 9 },
  { x: 159, height: 22, value: 4 },
  { x: 214, height: 62, value: 11 },
  { x: 270, height: 78, value: 14 },
  { x: 325, height: 39, value: 7 },
  { x: 381, height: 106, value: 19 },
  { x: 436, height: 67, value: 12 },
];
const ANALYTICS_LINE_POINTS: Array<[number, number]> = [
  [58, 136],
  [113, 136],
  [169, 130],
  [224, 130],
  [280, 124],
  [335, 136],
  [391, 112],
  [446, 124],
];
const ANALYTICS_LINE = smoothPath(ANALYTICS_LINE_POINTS);
const ANALYTICS_AREA = `${ANALYTICS_LINE} L 446 142 L 58 142 Z`;

const FUNNEL_ROWS = [
  { label: "Imported", value: 240, width: 100 },
  { label: "Researched", value: 212, width: 88 },
  { label: "Drafted", value: 186, width: 78 },
  { label: "Approved", value: 168, width: 70 },
  { label: "Sent", value: 128, width: 53 },
];

export function AnimatedAnalyticsMockup() {
  return (
    <div
      role="img"
      aria-label="Animated preview of Evidraft analytics: sent versus replied performance chart, funnel and reply metrics from stored records"
      className="relative mx-auto min-w-0 w-full max-w-[620px]"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-8 rounded-[40px] bg-emerald-400/10 blur-3xl"
      />

      <div className="animate-float-slow relative">
        <div className="relative overflow-hidden rounded-[28px] border border-sage-200/80 bg-white p-2.5 shadow-elevated">
          <div className="overflow-hidden rounded-[20px] border border-sage-200/70 bg-white">
            {/* Chrome */}
            <div className="flex items-center justify-between gap-3 border-b border-sage-100 bg-sage-50/70 px-4 py-3">
              <div className="flex items-center gap-1.5" aria-hidden>
                <span className="h-2.5 w-2.5 rounded-full bg-rose-300" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
              </div>
              <p className="truncate text-[11px] font-medium text-sage-500">Analytics · Last 14 days</p>
              <span className="shrink-0 rounded-full border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-[9.5px] font-semibold text-emerald-700">
                Stored records only
              </span>
            </div>

            <div className="space-y-4 p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[13px] font-semibold text-navy-950">Outreach performance</p>
                  <p className="text-[11px] text-sage-500">Measured across every stored send event</p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-sage-200/80 bg-white px-2 py-0.5 text-[9.5px] font-semibold text-sage-500">
                  <TrendingUp className="h-2.5 w-2.5 text-emerald-600" /> +14 days
                </span>
              </div>

              {/* Mini KPI row */}
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "Sent", value: "128", note: "emails", icon: Send, tone: "text-emerald-700 bg-emerald-50 ring-emerald-200/70" },
                  { label: "Delivered", value: "94.2%", note: "of sent", icon: CheckCircle2, tone: "text-teal-700 bg-teal-50 ring-teal-200/70" },
                  { label: "Reply rate", value: "5.6%", note: "7 replies", icon: BadgeCheck, tone: "text-amber-700 bg-amber-50 ring-amber-200/70" },
                ].map((metric) => {
                  const Icon = metric.icon;
                  return (
                    <div key={metric.label} className="rounded-xl border border-sage-200/80 bg-white px-2.5 py-2.5 shadow-[0_1px_2px_rgba(10,22,38,0.03)]">
                      <div className="flex items-center justify-between gap-1">
                        <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-sage-400">{metric.label}</p>
                        <span className={cn("flex h-5 w-5 items-center justify-center rounded-md ring-1 ring-inset", metric.tone)}>
                          <Icon className="h-2.5 w-2.5" />
                        </span>
                      </div>
                      <p className="mt-1.5 text-[17px] font-semibold leading-none tabular-nums tracking-[-0.03em] text-navy-950">
                        {metric.value}
                      </p>
                      <p className="mt-1 text-[9.5px] text-sage-400">{metric.note}</p>
                    </div>
                  );
                })}
              </div>

              {/* Animated combo chart */}
              <div className="rounded-xl border border-sage-200/80 bg-sage-50/40 p-3">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <p className="text-[11px] font-semibold text-navy-900">Sent vs replied</p>
                  <div className="flex items-center gap-3 text-[9.5px] font-medium text-sage-500">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Sent
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" /> Replied
                    </span>
                  </div>
                </div>
                <svg viewBox="0 0 480 170" className="h-auto w-full" aria-hidden>
                  <defs>
                    <linearGradient id="pp-landing-bar" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#059669" />
                      <stop offset="100%" stopColor="#6ee7b7" stopOpacity="0.65" />
                    </linearGradient>
                    <linearGradient id="pp-landing-area" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.26" />
                      <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <g className="chart-grid-line">
                    <line x1="30" y1="142" x2="474" y2="142" />
                    <line x1="30" y1="102" x2="474" y2="102" />
                    <line x1="30" y1="62" x2="474" y2="62" />
                    <line x1="30" y1="22" x2="474" y2="22" />
                  </g>
                  {ANALYTICS_BARS.map((bar, index) => (
                    <rect
                      key={bar.x}
                      x={bar.x}
                      y={142 - bar.height}
                      width="20"
                      height={bar.height}
                      rx="5"
                      fill="url(#pp-landing-bar)"
                      className="animate-bar-y"
                      style={{ animationDelay: `${index * 0.08}s` }}
                    />
                  ))}
                  <path d={ANALYTICS_AREA} fill="url(#pp-landing-area)" opacity="0.9" />
                  <path
                    d={ANALYTICS_LINE}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="animate-draw-chart"
                  />
                  {ANALYTICS_LINE_POINTS.map(([x, y], index) => (
                    <circle
                      key={x}
                      cx={x}
                      cy={y}
                      r={index === 6 ? 4 : 2.6}
                      fill="#fff"
                      stroke="#f59e0b"
                      strokeWidth={index === 6 ? 2.4 : 1.8}
                      className="animate-rise"
                      style={{ animationDelay: `${0.9 + index * 0.08}s` }}
                    />
                  ))}
                  {["12", "15", "18", "21", "23", "25"].map((label, index) => (
                    <text
                      key={label}
                      x={[48, 128, 208, 288, 368, 448][index]}
                      y="162"
                      textAnchor="middle"
                      fontSize="9"
                      fill="#83ab97"
                    >
                      Dec {label}
                    </text>
                  ))}
                </svg>
                <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-sage-200/60 pt-2">
                  <span className="text-[9.5px] text-sage-500">Peak sending day</span>
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9.5px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200/70">
                    Dec 23 · 19 sent
                  </span>
                </div>
              </div>

              {/* Animated funnel */}
              <div className="space-y-2">
                {FUNNEL_ROWS.map((row, index) => (
                  <div key={row.label} className="flex items-center gap-2.5">
                    <span className="w-16 shrink-0 text-[10px] font-medium text-sage-500">{row.label}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-sage-100">
                      <div
                        className="animate-fill-x h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400"
                        style={{ width: `${row.width}%`, animationDelay: `${0.25 + index * 0.12}s` }}
                      />
                    </div>
                    <span className="w-7 shrink-0 text-right text-[10px] font-semibold tabular-nums text-navy-900">{row.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Floating analytics cards */}
      <div className="animate-float-card absolute -right-3 top-10 hidden rounded-2xl border border-sage-200/80 bg-white/95 px-4 py-3 shadow-elevated backdrop-blur sm:block lg:-right-6">
        <p className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-sage-400">Opens tracked</p>
        <p className="mt-1 inline-flex items-center gap-2 text-[20px] font-semibold leading-none tracking-[-0.02em] text-navy-950">
          0 <EyeOff className="h-4 w-4 text-emerald-600" />
        </p>
      </div>

      <div className="animate-float-card-delayed absolute -bottom-6 -left-3 hidden items-center gap-3 rounded-2xl border border-sage-200/80 bg-white/95 px-4 py-3 shadow-elevated backdrop-blur sm:flex lg:-left-6">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/70">
          <Users className="h-4 w-4" />
        </span>
        <div className="leading-tight">
          <p className="text-[11px] font-semibold text-navy-950">Reply intelligence</p>
          <p className="text-[10px] text-sage-500">Positive, neutral and negative</p>
        </div>
      </div>
    </div>
  );
}

const REVIEW_EVIDENCE = [
  { source: "atlaslogistics.example/about", confidence: 92, note: "Three hubs across Victoria" },
  { source: "atlaslogistics.example/locations", confidence: 84, note: "Warehouse coordination" },
  { source: "atlaslogistics.example/team", confidence: 78, note: "Operations lead listed" },
];

export function AnimatedReviewMockup() {
  return (
    <div
      role="img"
      aria-label="Animated preview of the Evidraft draft review workspace showing evidence sources, confidence scores, missing-info warnings and an approval gate"
      className="relative mx-auto min-w-0 w-full max-w-[580px]"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-8 rounded-[40px] bg-emerald-400/10 blur-3xl"
      />

      <div className="animate-float-slow relative">
        <div className="relative overflow-hidden rounded-[28px] border border-sage-200/80 bg-white p-2.5 shadow-elevated">
          <div className="overflow-hidden rounded-[20px] border border-sage-200/70 bg-white">
            {/* Chrome */}
            <div className="flex items-center justify-between gap-3 border-b border-sage-100 bg-sage-50/70 px-4 py-3">
              <div className="flex items-center gap-1.5" aria-hidden>
                <span className="h-2.5 w-2.5 rounded-full bg-rose-300" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
              </div>
              <p className="truncate text-[11px] font-medium text-sage-500">Draft review · Atlas Logistics</p>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[9.5px] font-semibold text-amber-700">
                <span className="animate-pulse-soft h-1.5 w-1.5 rounded-full bg-amber-500" /> Needs review
              </span>
            </div>

            <div className="p-4 sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[13px] font-semibold text-navy-950">Evidence first, then approval</p>
                  <p className="text-[11px] text-sage-500">Every claim carries its source and confidence</p>
                </div>
                <span className="hidden shrink-0 rounded-full border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-[9.5px] font-semibold text-emerald-700 sm:inline-flex">
                  Consultative · v2
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-[0.95fr_1.05fr]">
                {/* Evidence pane */}
                <div className="rounded-xl border border-sage-200/80 bg-sage-50/50 p-3">
                  <p className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-sage-400">Evidence used</p>
                  <div className="mt-2.5 space-y-2">
                    {REVIEW_EVIDENCE.map((item, index) => (
                      <div
                        key={item.source}
                        className="animate-rise rounded-lg border border-sage-200/70 bg-white p-2.5 shadow-[0_1px_2px_rgba(10,22,38,0.03)]"
                        style={{ animationDelay: `${0.15 + index * 0.15}s` }}
                      >
                        <div className="flex items-center gap-1.5">
                          <Globe className="h-3 w-3 shrink-0 text-emerald-600" />
                          <span className="min-w-0 flex-1 truncate text-[9.5px] font-medium text-sage-600">
                            {item.source}
                          </span>
                          <span className="shrink-0 text-[9px] font-semibold text-emerald-700">{item.confidence}%</span>
                        </div>
                        <p className="mt-1 truncate text-[10px] text-navy-900">{item.note}</p>
                        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-sage-100">
                          <div
                            className="animate-fill-x h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400"
                            style={{ width: `${item.confidence}%`, animationDelay: `${0.25 + index * 0.15}s` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-amber-200/80 bg-amber-50/80 px-2.5 py-2 text-[10px] leading-relaxed text-amber-800">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" />
                    Missing verified contact name — greeting uses the team name.
                  </div>
                </div>

                {/* Draft pane */}
                <div className="flex flex-col rounded-xl border border-sage-200/80 bg-white p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-sage-400">Draft email</p>
                    <span className="text-[9px] font-semibold text-emerald-700">86% confidence</span>
                  </div>
                  <p className="mt-2 text-[11.5px] font-semibold leading-snug text-navy-950">
                    A question about your three distribution hubs
                  </p>
                  <div className="my-2 h-px bg-sage-100" />
                  <p className="text-[10.5px] leading-relaxed text-sage-600">
                    Hello Atlas Logistics Team,
                    <br />
                    While reviewing your website, we noticed you operate three distribution hubs across Victoria. We
                    partner with logistics teams to streamline warehouse coordination — would a short conversation be
                    useful?
                    <span className="animate-caret ml-0.5 inline-block h-3 w-px translate-y-0.5 bg-emerald-600" aria-hidden />
                  </p>

                  <div className="mt-3 rounded-lg border border-sage-200/70 bg-sage-50/70 px-2.5 py-2">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-sage-400">Reasoning</p>
                    <p className="mt-1 text-[10px] leading-relaxed text-sage-600">
                      Grounded in three sourced facts; no invented metrics or names.
                    </p>
                  </div>

                  <div className="mt-auto flex items-center gap-2 pt-3">
                    <span className="relative inline-flex h-8 flex-1 items-center justify-center gap-1.5 overflow-hidden rounded-lg bg-gradient-to-b from-emerald-500 to-emerald-600 px-2.5 text-[11px] font-semibold text-white shadow-[0_1px_2px_rgba(5,46,38,0.25),0_10px_22px_-10px_rgba(16,185,129,0.6),inset_0_1px_0_rgba(255,255,255,0.22)]">
                      <span className="animate-shine absolute inset-y-0 left-0 w-1/3 bg-white/25 blur-[2px]" aria-hidden />
                      <Check className="relative h-3 w-3" /> Approve draft
                    </span>
                    <span className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-sage-200 bg-white px-2.5 text-[11px] font-medium text-sage-700">
                      <RefreshCw className="h-3 w-3" /> Regen
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-2 rounded-lg border border-sage-200/70 bg-sage-50/60 px-3 py-2 text-[10px] text-sage-500">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                Editing an approved draft resets approval and cancels queued sends.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Floating cards */}
      <div className="animate-float-card absolute -right-3 top-12 hidden items-center gap-2.5 rounded-2xl border border-sage-200/80 bg-white/95 px-3.5 py-2.5 shadow-elevated backdrop-blur sm:flex lg:-right-6">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/70">
          <CheckCircle2 className="h-4 w-4" />
        </span>
        <div className="leading-tight">
          <p className="text-[11px] font-semibold text-navy-950">Source verified</p>
          <p className="text-[10px] text-sage-500">92% confidence</p>
        </div>
      </div>

      <div className="animate-float-card-delayed absolute -bottom-6 -left-3 hidden items-center gap-2.5 rounded-2xl border border-sage-200/80 bg-white/95 px-3.5 py-2.5 shadow-elevated backdrop-blur sm:flex lg:-left-6">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-200/70">
          <BadgeCheck className="h-4 w-4" />
        </span>
        <div className="leading-tight">
          <p className="text-[11px] font-semibold text-navy-950">Approval gate</p>
          <p className="text-[10px] text-sage-500">Nothing sends until you approve</p>
        </div>
      </div>
    </div>
  );
}

const FLOW_STEPS: Array<{ icon: LucideIcon; label: string }> = [
  { icon: FileSpreadsheet, label: "Import" },
  { icon: Sparkles, label: "Research" },
  { icon: PenLine, label: "Draft" },
  { icon: BadgeCheck, label: "Approve" },
  { icon: Send, label: "Send" },
  { icon: BarChart3, label: "Measure" },
];

export function WorkflowFlowStrip() {
  return (
    <div data-reveal className="mx-auto mt-12 hidden max-w-5xl lg:block">
      <div className="relative flex items-start justify-between rounded-2xl border border-sage-200/80 bg-white px-10 py-5 shadow-card">
        <div
          aria-hidden
          className="absolute left-[10%] right-[10%] top-10 h-px -translate-y-1/2 bg-gradient-to-r from-emerald-200 via-teal-300 to-emerald-200"
        />
        <span
          aria-hidden
          className="animate-flow-dot absolute top-10 h-2 w-2 -translate-y-1/2 rounded-full bg-emerald-500 shadow-[0_0_0_4px_rgba(16,185,129,0.18)]"
        />
        {FLOW_STEPS.map((step, index) => {
          const Icon = step.icon;
          return (
            <div key={step.label} className="relative flex w-20 flex-col items-center gap-2">
              <span className="relative z-10 flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-200/70 bg-white text-emerald-700 shadow-sm">
                <Icon className="h-4 w-4" aria-hidden />
                <span
                  aria-hidden
                  className="animate-node-ring absolute inset-0 rounded-xl ring-2 ring-emerald-400/50"
                  style={{ animationDelay: `${index * 0.35}s` }}
                />
              </span>
              <span className="text-[11px] font-semibold text-sage-600">{step.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
