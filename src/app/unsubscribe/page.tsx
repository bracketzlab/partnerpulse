import type { Metadata } from "next";
import { Activity } from "lucide-react";
import { UnsubscribeConfirm } from "./unsubscribe-confirm";

export const metadata: Metadata = {
  title: "Unsubscribe",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const raw = params.token;
  const token = (Array.isArray(raw) ? raw[0] : raw) || "";

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-navy-950 px-4 py-10 sm:px-6">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 grid-pattern-dark opacity-70" />
        <div className="animate-aurora absolute -right-24 -top-24 h-96 w-96 rounded-full bg-emerald-500/20 blur-[110px]" />
        <div className="absolute -left-24 bottom-0 h-80 w-80 rounded-full bg-sky-500/12 blur-[100px]" />
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-lg flex-1 flex-col">
        <div className="mb-8 flex items-center justify-center gap-3 text-white">
          <span className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-300 via-emerald-400 to-emerald-600 shadow-[0_10px_28px_-8px_rgba(17,184,156,0.7)] ring-1 ring-white/25">
            <Activity className="h-5 w-5 text-navy-950" strokeWidth={2.6} />
          </span>
          <div className="leading-tight">
            <p className="text-[15px] font-semibold tracking-[-0.01em]">PartnerPulse</p>
            <p className="text-[9.5px] font-semibold uppercase tracking-[0.22em] text-emerald-300/80">by BracketzLab</p>
          </div>
        </div>

        <main className="flex flex-1 items-center justify-center pb-8">
          <div className="w-full rounded-[26px] border border-white/10 bg-white/[0.06] p-2 backdrop-blur-xl shadow-[0_40px_100px_-40px_rgba(0,0,0,0.9)]">
            <UnsubscribeConfirm token={token} />
          </div>
        </main>

        <p className="text-center text-[11px] text-navy-300/60">
          BracketzLab · PartnerPulse · Research with care, send with consent.
        </p>
      </div>
    </div>
  );
}
