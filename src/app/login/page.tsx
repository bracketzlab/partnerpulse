import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Activity, BadgeCheck, Database, ShieldCheck } from "lucide-react";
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
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-navy-950 via-navy-950 to-navy-900 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute inset-0 grid-pattern opacity-40" />
        <div className="absolute -left-24 top-1/3 h-80 w-80 rounded-full bg-teal-500/20 blur-3xl" />
        <div className="absolute -right-16 bottom-10 h-72 w-72 rounded-full bg-sky-500/10 blur-3xl" />

        <div className="relative z-10 flex items-center gap-3 px-12 pt-12">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-teal-400 to-teal-600 shadow-lg shadow-teal-900/40">
            <Activity className="h-5 w-5 text-white" strokeWidth={2.4} />
          </span>
          <div className="leading-tight">
            <p className="text-lg font-semibold tracking-tight">PartnerPulse</p>
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-teal-300/80">by BracketzLab</p>
          </div>
        </div>

        <div className="relative z-10 px-12 py-10">
          <p className="mb-4 inline-flex items-center rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.14em] text-teal-200">
            Research-led B2B outreach
          </p>
          <h1 className="max-w-xl text-balance text-4xl font-semibold leading-[1.12] tracking-tight">
            Thoughtful outreach, backed by evidence — reviewed by you.
          </h1>
          <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-navy-200">
            Import prospects, research their business, generate grounded email drafts in your chosen tone, approve every
            message, then send in carefully paced campaigns.
          </p>

          <div className="mt-10 space-y-5">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex gap-3.5">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.07] ring-1 ring-white/10">
                    <Icon className="h-4 w-4 text-teal-300" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-white">{item.title}</p>
                    <p className="mt-0.5 max-w-md text-[13px] leading-relaxed text-navy-300">{item.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 border-t border-white/10 px-12 py-6 text-xs text-navy-300">
          Internal outreach platform · BracketzLab
        </div>
      </section>

      <section className="flex items-center justify-center bg-[#f6f8fb] px-5 py-12 sm:px-8">
        <div className="w-full max-w-[400px]">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-teal-700">
              <Activity className="h-5 w-5 text-white" strokeWidth={2.4} />
            </span>
            <div className="leading-tight">
              <p className="text-lg font-semibold tracking-tight text-navy-950">PartnerPulse</p>
              <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-teal-700">by BracketzLab</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-7 shadow-elevated sm:p-8">
            <h2 className="text-2xl font-semibold tracking-tight text-navy-950">Welcome back</h2>
            <p className="mt-1.5 text-sm text-slate-500">Sign in to your outreach workspace.</p>
            <div className="mt-6">
              <LoginForm />
            </div>
          </div>

          <p className="mt-6 text-center text-xs text-slate-400">
            BracketzLab · PartnerPulse · Research with care, send with consent.
          </p>
        </div>
      </section>
    </div>
  );
}
