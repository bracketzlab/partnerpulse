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
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-navy-950 px-4 py-8 sm:px-6 lg:px-10">
      {/* Aurora backdrop */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 grid-pattern-dark opacity-80" />
        <div className="animate-aurora absolute -left-32 top-[-10%] h-[420px] w-[420px] rounded-full bg-teal-500/25 blur-[110px]" />
        <div className="absolute -right-20 bottom-[-15%] h-[460px] w-[460px] rounded-full bg-sky-500/15 blur-[120px]" />
        <div className="absolute left-1/2 top-1/2 h-[300px] w-[300px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-teal-400/10 blur-[100px]" />
      </div>

      <div className="relative z-10 grid w-full max-w-6xl overflow-hidden rounded-[28px] border border-white/10 bg-white shadow-[0_40px_120px_-40px_rgba(0,0,0,0.85)] lg:grid-cols-[1.02fr_0.98fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-navy-900 via-navy-950 to-[#07111f] p-10 text-white lg:flex xl:p-12">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 grid-pattern-dark opacity-60" />
          <div className="absolute -left-20 top-1/4 h-72 w-72 rounded-full bg-teal-500/25 blur-3xl" />
          <div className="absolute -right-16 bottom-0 h-72 w-72 rounded-full bg-sky-500/15 blur-3xl" />
        </div>

        <div className="relative z-10 flex items-center gap-3">
          <span className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-300 via-teal-400 to-teal-600 shadow-[0_12px_32px_-10px_rgba(17,184,156,0.8)] ring-1 ring-white/25">
            <span className="absolute inset-[1px] rounded-[15px] bg-gradient-to-b from-white/25 to-transparent" />
            <Activity className="relative h-5 w-5 text-navy-950" strokeWidth={2.6} />
          </span>
          <div className="leading-tight">
            <p className="text-[17px] font-semibold tracking-[-0.01em]">PartnerPulse</p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-teal-300/80">by BracketzLab</p>
          </div>
        </div>

        <div className="relative z-10 py-10">
          <p className="mb-5 inline-flex items-center gap-1.5 rounded-full border border-teal-300/20 bg-teal-400/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-teal-200">
            <Sparkles className="h-3 w-3" /> Research-led B2B outreach
          </p>
          <h1 className="max-w-xl text-balance text-[38px] font-semibold leading-[1.1] tracking-[-0.03em] xl:text-[42px]">
            Thoughtful outreach, <span className="text-gradient-aurora">backed by evidence</span> — reviewed by you.
          </h1>
          <p className="mt-5 max-w-lg text-[14.5px] leading-relaxed text-navy-200/85">
            Import prospects, research their business, generate grounded email drafts in your chosen tone, approve every
            message, then send in carefully paced campaigns.
          </p>

          <div className="mt-9 space-y-3.5">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex gap-3.5 rounded-2xl border border-white/[0.07] bg-white/[0.04] p-3.5 backdrop-blur-sm transition-colors hover:bg-white/[0.07]"
                >
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-400/10 text-teal-300 ring-1 ring-inset ring-teal-300/20">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[13.5px] font-medium text-white">{item.title}</p>
                    <p className="mt-0.5 max-w-md text-[12.5px] leading-relaxed text-navy-200/75">{item.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-5 text-[11px] text-navy-300/70">
          <span>Internal outreach platform · BracketzLab</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-teal-400" /> Compliance-first
          </span>
        </div>
      </section>

      <section className="relative flex items-center justify-center bg-white px-5 py-12 sm:px-10 lg:px-12">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-teal-50/70 to-transparent lg:hidden" />
        <div className="relative w-full max-w-[400px]">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-400 to-teal-600 shadow-[0_10px_24px_-10px_rgba(17,184,156,0.8)]">
              <Activity className="h-5 w-5 text-white" strokeWidth={2.5} />
            </span>
            <div className="leading-tight">
              <p className="text-lg font-semibold tracking-[-0.01em] text-navy-950">PartnerPulse</p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-teal-700">by BracketzLab</p>
            </div>
          </div>

          <div className="mb-7">
            <p className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-500" /> Secure workspace
            </p>
            <h2 className="text-[28px] font-semibold leading-tight tracking-[-0.03em] text-navy-950">Welcome back</h2>
            <p className="mt-1.5 text-sm text-slate-500">Sign in to your outreach workspace.</p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card sm:p-7">
            <LoginForm />
          </div>

          <div className="mt-6 flex flex-col items-center gap-2.5 text-[11px] text-slate-400">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 font-medium text-slate-500 transition-colors hover:text-teal-700"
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
