"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarClock, Pause, Play, Send, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { postJson, errorMessage } from "@/lib/client-api";
import { formatDateTime, toDateTimeLocalValue } from "@/lib/format";

export interface CampaignControlProps {
  id: string;
  name: string;
  status: string;
  lastError: string | null;
  startAt: string | null;
  nextSendAt: string | null;
  accountStatus: string;
  accountEmail: string;
  pendingCount: number;
  scheduledAt: string | null;
}

export function CampaignControls({ campaign }: { campaign: CampaignControlProps }) {
  const router = useRouter();
  const [working, setWorking] = useState<string | null>(null);
  const [startOpen, setStartOpen] = useState(false);
  const [mode, setMode] = useState<"now" | "schedule">("now");
  const [scheduleAt, setScheduleAt] = useState("");
  const [stopOpen, setStopOpen] = useState(false);

  const { status } = campaign;
  const isDraft = status === "DRAFT";
  const isActive = ["ACTIVE", "SCHEDULED"].includes(status);
  const isPaused = status === "PAUSED";
  const canStop = ["DRAFT", "SCHEDULED", "ACTIVE", "PAUSED"].includes(status);
  const accountReady = campaign.accountStatus === "CONNECTED";

  // Refresh periodically while a campaign can be sending so delivery updates appear.
  useEffect(() => {
    if (!["ACTIVE", "SCHEDULED"].includes(status)) return;
    const timer = setInterval(() => router.refresh(), 8000);
    return () => clearInterval(timer);
  }, [status, router]);

  async function runAction(action: "pause" | "resume" | "stop" | "start", body?: unknown) {
    setWorking(action);
    try {
      await postJson(`/api/campaigns/${campaign.id}/${action}`, body);
      if (action === "start") {
        const scheduled = body && typeof body === "object" && "startAt" in body && Boolean((body as { startAt?: string }).startAt);
        toast.success(scheduled ? "Campaign scheduled. It will begin at the chosen time." : "Campaign started. The worker will send at the configured pace.");
      } else if (action === "pause") {
        toast.success("Campaign paused. Queued emails will not send until you resume.");
      } else if (action === "resume") {
        toast.success("Campaign resumed.");
      } else {
        toast.success("Campaign stopped. Queued emails were cancelled.");
      }
      setStartOpen(false);
      setStopOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, "Could not update the campaign."));
      router.refresh();
    } finally {
      setWorking(null);
    }
  }

  function openStart() {
    setMode("now");
    setScheduleAt(toDateTimeLocalValue(new Date(Date.now() + 60 * 60 * 1000)));
    setStartOpen(true);
  }

  function submitStart() {
    if (mode === "schedule") {
      if (!scheduleAt) {
        toast.error("Choose a date and time to schedule the campaign.");
        return;
      }
      const parsed = new Date(scheduleAt);
      if (Number.isNaN(parsed.getTime())) {
        toast.error("Enter a valid schedule date and time.");
        return;
      }
      if (parsed.getTime() <= Date.now()) {
        toast.error("Choose a future date and time, or start immediately.");
        return;
      }
      void runAction("start", { startAt: parsed.toISOString() });
      return;
    }
    void runAction("start", {});
  }

  const busy = working !== null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {isDraft ? (
        <Button size="sm" onClick={openStart} disabled={busy} title={!accountReady ? `Reconnect ${campaign.accountEmail} first` : undefined}>
          <Send className="mr-1.5 h-3.5 w-3.5" /> Start campaign
        </Button>
      ) : null}

      {isActive ? (
        <Button variant="outline" size="sm" onClick={() => runAction("pause")} loading={working === "pause"} disabled={busy}>
          <Pause className="mr-1.5 h-3.5 w-3.5" /> Pause
        </Button>
      ) : null}

      {isPaused ? (
        <Button size="sm" onClick={() => runAction("resume")} loading={working === "resume"} disabled={busy || !accountReady}>
          <Play className="mr-1.5 h-3.5 w-3.5" /> Resume
        </Button>
      ) : null}

      {canStop ? (
        <Button
          variant="outline"
          size="sm"
          className="text-rose-700 hover:bg-rose-50 hover:text-rose-800"
          onClick={() => setStopOpen(true)}
          disabled={busy}
        >
          <Square className="mr-1.5 h-3.5 w-3.5" /> Stop
        </Button>
      ) : null}

      <Dialog open={startOpen} onOpenChange={(open) => !busy && setStartOpen(open)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Start “{campaign.name}”</DialogTitle>
            <DialogDescription>
              {campaign.pendingCount} queued email{campaign.pendingCount === 1 ? "" : "s"} will be sent from {campaign.accountEmail} at
              the campaign’s limits. Only recipients with a current approved email, no suppression and no unsubscribe are sent.
            </DialogDescription>
          </DialogHeader>
          {!accountReady ? (
            <p className="rounded-xl border border-rose-200/80 bg-rose-50/80 px-3 py-2 text-xs text-rose-800">
              {campaign.accountEmail} is not connected. Reconnect it in Email Accounts before starting.
            </p>
          ) : null}
          <div className="space-y-3">
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-sage-200/80 p-3 has-[:checked]:border-emerald-500 has-[:checked]:bg-emerald-50/60">
              <input
                type="radio"
                name="campaign-start-mode"
                className="mt-1 h-4 w-4 accent-emerald-600"
                checked={mode === "now"}
                onChange={() => setMode("now")}
              />
              <span>
                <span className="block text-sm font-medium text-navy-950">Start immediately</span>
                <span className="mt-0.5 block text-xs text-sage-500">
                  The worker sends the first email as soon as limits allow.
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-sage-200/80 p-3 has-[:checked]:border-emerald-500 has-[:checked]:bg-emerald-50/60">
              <input
                type="radio"
                name="campaign-start-mode"
                className="mt-1 h-4 w-4 accent-emerald-600"
                checked={mode === "schedule"}
                onChange={() => setMode("schedule")}
              />
              <span className="flex-1">
                <span className="flex items-center gap-1.5 text-sm font-medium text-navy-950">
                  <CalendarClock className="h-4 w-4 text-emerald-700" /> Schedule for later
                </span>
                <span className="mt-0.5 block text-xs text-sage-500">Keep the campaign scheduled until the selected time.</span>
                {mode === "schedule" ? (
                  <span className="mt-2 block space-y-1.5">
                    <Label htmlFor="schedule-start">Start date &amp; time</Label>
                    <Input
                      id="schedule-start"
                      type="datetime-local"
                      value={scheduleAt}
                      onChange={(event) => setScheduleAt(event.target.value)}
                    />
                  </span>
                ) : null}
              </span>
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStartOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={submitStart} loading={working === "start"} disabled={busy || !accountReady}>
              {mode === "schedule" ? "Schedule campaign" : "Start sending"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={stopOpen} onOpenChange={(open) => !busy && setStopOpen(open)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Stop this campaign?</DialogTitle>
            <DialogDescription>
              Stopping is permanent. Any queued emails that have not been sent will be cancelled; emails already sent are unchanged.
              {campaign.startAt ? ` Started ${formatDateTime(campaign.startAt)}.` : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStopOpen(false)} disabled={busy}>
              Keep campaign
            </Button>
            <Button variant="destructive" onClick={() => runAction("stop")} loading={working === "stop"} disabled={busy}>
              <Square className="mr-1.5 h-4 w-4" /> Stop campaign
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
