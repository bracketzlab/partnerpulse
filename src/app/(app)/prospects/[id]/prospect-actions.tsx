"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, RefreshCw, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiFetch, deleteJson, errorMessage, postJson } from "@/lib/client-api";

export function ProspectDetailActions({
  prospectId,
  status,
  email,
}: {
  prospectId: string;
  status: string;
  email: string | null;
}) {
  const router = useRouter();
  const [researching, setResearching] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);

  const researchBlocked = ["UNSUBSCRIBED", "BOUNCED", "ARCHIVED"].includes(status);
  const archived = status === "ARCHIVED";
  const canArchive = !archived && status !== "UNSUBSCRIBED" && status !== "BOUNCED";

  async function runResearch() {
    setResearching(true);
    try {
      const result = await postJson<{ research: { status: string; needsManualReview?: boolean } }>(
        `/api/prospects/${prospectId}/research`,
      );
      toast.success(
        result.research.status === "COMPLETED"
          ? "Research completed with verifiable evidence."
          : "Research finished, but needs manual review before emails can be generated.",
      );
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, "Research could not be completed. Please try again."));
      router.refresh();
    } finally {
      setResearching(false);
    }
  }

  async function archive() {
    setArchiving(true);
    try {
      await deleteJson(`/api/prospects/${prospectId}`);
      toast.success("Prospect archived. Any queued emails for it were skipped.");
      setConfirmArchive(false);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, "Could not archive this prospect."));
    } finally {
      setArchiving(false);
    }
  }

  async function restore() {
    setRestoring(true);
    try {
      await postJson(`/api/prospects/${prospectId}/restore`);
      toast.success("Prospect restored.");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, "Could not restore this prospect."));
    } finally {
      setRestoring(false);
    }
  }

  return (
    <>
      {archived ? (
        <Button variant="outline" size="sm" onClick={restore} loading={restoring}>
          <RotateCcw className="mr-1.5 h-4 w-4" /> Restore
        </Button>
      ) : (
        <>
          <Button
            size="sm"
            onClick={runResearch}
            loading={researching}
            disabled={researchBlocked}
            title={researchBlocked ? "Unsubscribed, bounced or archived prospects cannot be researched" : undefined}
          >
            <Sparkles className="mr-1.5 h-4 w-4" /> {researching ? "Researching…" : "Run AI research"}
          </Button>
          {canArchive ? (
            <Button variant="outline" size="sm" onClick={() => setConfirmArchive(true)}>
              <Archive className="mr-1.5 h-4 w-4" /> Archive
            </Button>
          ) : null}
        </>
      )}

      <Dialog open={confirmArchive} onOpenChange={setConfirmArchive}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Archive this prospect?</DialogTitle>
            <DialogDescription>
              Archiving keeps research, drafts, events and campaign history intact for your records.
              {email ? ` No further emails can be generated or sent to ${email}.` : " The prospect will be excluded from outreach."} You can
              restore it later if it has not unsubscribed or been suppressed.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmArchive(false)} disabled={archiving}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={archive} loading={archiving}>
              <Archive className="mr-1.5 h-4 w-4" /> Archive prospect
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
