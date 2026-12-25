import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Activity, ArrowLeft, BadgeCheck, Database, ShieldCheck, Sparkles } from "lucide-react";
import { getCurrentSession } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

const HIGHLIGHTS = [
  {
    icon: Database,
    title: "Every email starts with evidence",
    description: "Prospect research is grounded in fetched website content and cited sources — never invented facts.",
  },
  {
    icon: BadgeCheck,
    title: "Human review before anything sends",
    description: "Tones, confidence scores, warnings and evidence are shown for every draft. Nothing goes out unreviewed.",
  },
  {
    icon: ShieldCheck,
    title: "Compliance built into sending",
    description: "Suppression lists, one-click unsubscribe, postal footers and conservative Gmail / Resend limits.",
  },
];

export default async function LoginPage() {
  const session = await getCurrentSession();
  if (session) redirect("/dashboard");

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-sage-50 px-4 py-8 sm:px-6 lg:px-10">
      {/* Sage & emerald backdrop */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 grid-pattern opacity-40" />
        <div className="animate-aurora absolute -left-32 top-[-10%] h-[420px] w-[420px] rounded-full bg-emerald-400/20 blur-[110px]" />
        <div className="absolute -right-20 bottom-[-15%] h-[460px] w-[460px] rounded-full bg-teal-300/20 blur-[120px]" />
        <div className="absolute left-1/2 top-1/2 h-[300px] w-[300px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-300/10 blur-[100px]" />
      </div>

      <div className="relative z-10 grid w-full max-w-6xl overflow-hidden rounded-[28px] border border-sage-200/80 bg-white shadow-[0_40px_120px_-48px_rgba(15,61,49,0.55)] lg:grid-cols-[1.02fr_0.98fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#0f3d31] via-emerald-800 to-teal-900 p-10 text-white lg:flex xl:p-12">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 grid-pattern-dark opacity-60" />
          <div className="absolute -left-20 top-1/4 h-72 w-72 rounded-full bg-emerald-300/20 blur-3xl" />
          <div className="absolute -right-16 bottom-0 h-72 w-72 rounded-full bg-teal-400/15 blur-3xl" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/10 via-transparent to-white/[0.04]" />
        </div>

        <div className="relative z-10 flex items-center gap-3">
          <span className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-300 via-emerald-400 to-teal-500 shadow-[0_12px_32px_-10px_rgba(16,185,129,0.85)] ring-1 ring-white/25">
            <span className="absolute inset-[1px] rounded-[15px] bg-gradient-to-b from-white/30 to-transparent" />
            <Activity className="relative h-5 w-5 text-white drop-shadow-[0_1px_2px_rgba(6,78,59,0.4)]" strokeWidth={2.6} />
          </span>
          <div className="leading-tight">
            <p className="text-[17px] font-semibold tracking-[-0.01em]">PartnerPulse</p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-200/75">by BracketzLab</p>
          </div>
        </div>

        <div className="relative z-10 py-10">
          <p className="mb-5 inline-flex items-center gap-1.5 rounded-full border border-emerald-300/25 bg-emerald-400/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-200">
            <Sparkles className="h-3 w-3" /> Research-led B2B outreach
          </p>
          <h1 className="max-w-xl text-balance text-[38px] font-semibold leading-[1.1] tracking-[-0.03em] xl:text-[42px]">
            Thoughtful outreach,{" "}
            <span className="bg-gradient-to-r from-emerald-200 via-teal-100 to-emerald-300 bg-clip-text text-transparent">
              backed by evidence
            </span>{" "}
            — reviewed by you.
          </h1>
          <p className="mt-5 max-w-lg text-[14.5px] leading-relaxed text-emerald-50/80">
            Import prospects, research their business, generate grounded email drafts in your chosen tone, approve every
            message, then send in carefully paced campaigns.
          </p>

          <div className="mt-9 space-y-3.5">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex gap-3.5 rounded-2xl border border-white/10 bg-white/[0.05] p-3.5 backdrop-blur-sm transition-colors hover:bg-white/[0.09]"
                >
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-200 ring-1 ring-inset ring-emerald-300/25">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[13.5px] font-medium text-white">{item.title}</p>
                    <p className="mt-0.5 max-w-md text-[12.5px] leading-relaxed text-emerald-50/70">{item.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-5 text-[11px] text-emerald-100/60">
          <span>Internal outreach platform · BracketzLab</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" /> Compliance-first
          </span>
        </div>
      </section>

      <section className="relative flex items-center justify-center bg-white px-5 py-12 sm:px-10 lg:px-12">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-sage-50 to-transparent lg:hidden" />
        <div className="relative w-full max-w-[400px]">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-600 shadow-[0_10px_24px_-10px_rgba(16,185,129,0.75)] ring-1 ring-emerald-300/40">
              <span className="absolute inset-[1px] rounded-[13px] bg-gradient-to-b from-white/30 to-transparent" />
              <Activity className="relative h-5 w-5 text-white" strokeWidth={2.5} />
            </span>
            <div className="leading-tight">
              <p className="text-lg font-semibold tracking-[-0.01em] text-navy-950">PartnerPulse</p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-700">by BracketzLab</p>
            </div>
          </div>

          <div className="mb-7">
            <p className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-200/70 bg-emerald-50/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Secure workspace
            </p>
            <h2 className="text-[28px] font-semibold leading-tight tracking-[-0.03em] text-navy-950">Welcome back</h2>
            <p className="mt-1.5 text-sm text-sage-500">Sign in to your outreach workspace.</p>
          </div>

          <div className="rounded-2xl border border-sage-200/80 bg-white p-6 shadow-card sm:p-7">
            <LoginForm />
          </div>

          <div className="mt-6 flex flex-col items-center gap-2.5 text-[11px] text-sage-400">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 font-medium text-sage-500 transition-colors hover:text-emerald-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to PartnerPulse overview
            </Link>
            <p>BracketzLab · PartnerPulse · Research with care, send with consent.</p>
          </div>
        </div>
      </section>
      </div>
    </div>
  );
}
