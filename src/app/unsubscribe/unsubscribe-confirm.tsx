"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, MailX, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiFetch, errorMessage } from "@/lib/client-api";

interface UnsubscribeResult {
  ok: boolean;
  email?: string;
  organizationName?: string;
  alreadyUnsubscribed?: boolean;
  message?: string;
}

export function UnsubscribeConfirm({ token }: { token: string }) {
  const [state, setState] = useState<"confirm" | "working" | "done" | "error">("confirm");
  const [result, setResult] = useState<UnsubscribeResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const hasToken = useMemo(() => token.trim().length > 0, [token]);

  async function confirm() {
    setState("working");
    setError(null);
    try {
      const data = await apiFetch<UnsubscribeResult>("/api/unsubscribe", {
        method: "POST",
        body: JSON.stringify({ token }),
      });
      setResult(data);
      setState("done");
    } catch (err) {
      setError(errorMessage(err, "We could not process your unsubscribe request. Please try again."));
      setState("error");
    }
  }

  if (!hasToken) {
    return (
      <Card className="w-full rounded-[22px] border-0 shadow-none">
        <CardHeader className="items-center px-7 pb-2 pt-8 text-center">
          <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-200/70">
            <AlertTriangle className="h-6 w-6" />
          </span>
          <CardTitle className="text-[22px] tracking-[-0.02em]">Invalid unsubscribe link</CardTitle>
          <CardDescription className="max-w-sm leading-relaxed">
            This link is missing its unsubscribe token. Please use the link from the most recent email you received, or reply to that
            email and ask to be removed.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-7 pb-8" />
      </Card>
    );
  }

  if (state === "done" && result) {
    return (
      <Card className="w-full rounded-[22px] border-0 shadow-none">
        <CardHeader className="items-center px-7 pb-2 pt-8 text-center">
          <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70">
            <CheckCircle2 className="h-6 w-6" />
          </span>
          <CardTitle className="text-[22px] tracking-[-0.02em]">
            {result.alreadyUnsubscribed ? "You are already unsubscribed" : "You have been unsubscribed"}
          </CardTitle>
          <CardDescription className="max-w-sm leading-relaxed">
            {result.alreadyUnsubscribed
              ? "This address was already opted out. No further outreach emails will be sent to it."
              : `No further outreach emails will be sent to${result.email ? ` ${result.email}` : " your address"}.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 px-7 pb-8 text-center">
          {result.organizationName ? (
            <p className="rounded-xl border border-sage-100 bg-sage-50 px-4 py-3 text-xs leading-relaxed text-sage-500">
              This request was recorded for {result.organizationName}. You may still receive transactional or directly requested
              correspondence, but no further marketing or outreach emails.
            </p>
          ) : null}
          <p className="flex items-center justify-center gap-1.5 text-[11px] text-sage-400">
            <ShieldCheck className="h-3.5 w-3.5" /> You can close this tab now.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full rounded-[22px] border-0 shadow-none">
      <CardHeader className="items-center px-7 pb-2 pt-8 text-center">
        <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70">
          <MailX className="h-6 w-6" />
        </span>
        <CardTitle className="text-[22px] tracking-[-0.02em]">Unsubscribe from outreach emails</CardTitle>
        <CardDescription className="max-w-sm leading-relaxed">
          Confirm below and we will record your request so no further outreach emails are sent to this address from this sender.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 px-7 pb-8">
        {state === "error" ? (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] leading-relaxed text-rose-800">
            {error || "Something went wrong. Please try again."}
          </p>
        ) : null}
        <Button className="w-full" size="lg" onClick={confirm} loading={state === "working"} disabled={state === "working"}>
          Confirm unsubscribe
        </Button>
        <p className="text-center text-[11px] leading-relaxed text-sage-400">
          We only unsubscribe on your explicit confirmation, so email security scanners cannot trigger it accidentally. This action is
          permanent.
        </p>
      </CardContent>
    </Card>
  );
}
