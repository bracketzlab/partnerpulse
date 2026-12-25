"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch, errorMessage, patchJson, postJson } from "@/lib/client-api";

export interface ProspectEditable {
  id?: string;
  companyName: string;
  contactName: string | null;
  decisionMakerRole: string | null;
  email: string | null;
  website: string | null;
  linkedinUrl: string | null;
  country: string | null;
  industry: string | null;
  companySize: string | null;
  opportunity: string | null;
  businessEvidence: string | null;
  researchSource: string | null;
  priority: string;
  notes: string | null;
}

const EMPTY: ProspectEditable = {
  companyName: "",
  contactName: "",
  decisionMakerRole: "",
  email: "",
  website: "",
  linkedinUrl: "",
  country: "",
  industry: "",
  companySize: "",
  opportunity: "",
  businessEvidence: "",
  researchSource: "",
  priority: "MEDIUM",
  notes: "",
};

function toFormValues(prospect?: Partial<ProspectEditable>): Record<string, string> {
  const source = { ...EMPTY, ...(prospect || {}) };
  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(source)) {
    if (key === "id") continue;
    values[key] = value == null ? "" : String(value);
  }
  return values;
}

export function ProspectFormDialog({
  trigger,
  prospect,
  defaultOpen = false,
}: {
  trigger?: ReactNode;
  prospect?: ProspectEditable;
  defaultOpen?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [values, setValues] = useState<Record<string, string>>(() => toFormValues(prospect));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editing = Boolean(prospect?.id);

  function set(field: string, value: string) {
    setValues((previous) => ({ ...previous, [field]: value }));
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!values.companyName.trim()) {
      setError("Company name is required.");
      return;
    }
    const payload = {
      companyName: values.companyName.trim(),
      contactName: values.contactName.trim() || null,
      decisionMakerRole: values.decisionMakerRole.trim() || null,
      email: values.email.trim() || null,
      website: values.website.trim() || null,
      linkedinUrl: values.linkedinUrl.trim() || null,
      country: values.country.trim() || null,
      industry: values.industry.trim() || null,
      companySize: values.companySize.trim() || null,
      opportunity: values.opportunity.trim() || null,
      businessEvidence: values.businessEvidence.trim() || null,
      researchSource: values.researchSource.trim() || null,
      priority: values.priority,
      notes: values.notes.trim() || null,
    };
    setSaving(true);
    try {
      if (editing && prospect?.id) {
        await patchJson(`/api/prospects/${prospect.id}`, payload);
        toast.success("Prospect updated");
      } else {
        await apiFetch("/api/prospects", { method: "POST", body: JSON.stringify(payload) });
        toast.success("Prospect added");
      }
      setOpen(false);
      if (!editing) setValues(toFormValues(undefined));
      router.refresh();
    } catch (err) {
      setError(errorMessage(err, "Could not save this prospect."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setValues(toFormValues(prospect));
          setError(null);
        }
      }}
    >
      {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit prospect" : "Add a prospect"}</DialogTitle>
          <DialogDescription>
            Keep fields honest: leave contact names blank unless you know the real person. Missing details are fine —
            research and emails can fill gaps later.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          {error ? (
            <div role="alert" className="rounded-xl border border-rose-200/80 bg-rose-50/80 px-3 py-2 text-sm text-rose-700">
              {error}
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="pf-companyName">Company name *</Label>
              <Input
                id="pf-companyName"
                value={values.companyName}
                onChange={(event) => set("companyName", event.target.value)}
                maxLength={200}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-contactName">Contact name</Label>
              <Input
                id="pf-contactName"
                value={values.contactName}
                onChange={(event) => set("contactName", event.target.value)}
                placeholder="Only if verified"
                maxLength={150}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-decisionMakerRole">Decision maker / role</Label>
              <Input
                id="pf-decisionMakerRole"
                value={values.decisionMakerRole}
                onChange={(event) => set("decisionMakerRole", event.target.value)}
                placeholder="e.g. Founder, Operations Manager"
                maxLength={150}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-email">Email</Label>
              <Input
                id="pf-email"
                type="email"
                value={values.email}
                onChange={(event) => set("email", event.target.value)}
                placeholder="name@company.com"
                maxLength={254}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-priority">Priority</Label>
              <select
                id="pf-priority"
                value={values.priority}
                onChange={(event) => set("priority", event.target.value)}
                className="flex h-9 w-full rounded-xl border border-sage-200 bg-white px-3.5 text-sm text-navy-950 shadow-[inset_0_1px_2px_rgba(10,22,38,0.03)] transition hover:border-sage-300 focus-visible:border-emerald-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/10"
              >
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-website">Website</Label>
              <Input
                id="pf-website"
                value={values.website}
                onChange={(event) => set("website", event.target.value)}
                placeholder="https://company.com"
                maxLength={500}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-linkedinUrl">LinkedIn URL</Label>
              <Input
                id="pf-linkedinUrl"
                value={values.linkedinUrl}
                onChange={(event) => set("linkedinUrl", event.target.value)}
                placeholder="https://linkedin.com/company/…"
                maxLength={500}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-industry">Industry</Label>
              <Input
                id="pf-industry"
                value={values.industry}
                onChange={(event) => set("industry", event.target.value)}
                maxLength={100}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-country">Country</Label>
              <Input
                id="pf-country"
                value={values.country}
                onChange={(event) => set("country", event.target.value)}
                maxLength={100}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-companySize">Company size</Label>
              <Input
                id="pf-companySize"
                value={values.companySize}
                onChange={(event) => set("companySize", event.target.value)}
                placeholder="e.g. 50–200 employees"
                maxLength={60}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-researchSource">Research source URL</Label>
              <Input
                id="pf-researchSource"
                value={values.researchSource}
                onChange={(event) => set("researchSource", event.target.value)}
                placeholder="https://…"
                maxLength={300}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="pf-businessEvidence">Business evidence / notes</Label>
              <Textarea
                id="pf-businessEvidence"
                value={values.businessEvidence}
                onChange={(event) => set("businessEvidence", event.target.value)}
                placeholder="Facts you have verified from public sources. Marked as unverified hints until research confirms them."
                rows={2}
                maxLength={5000}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="pf-opportunity">Potential opportunity</Label>
              <Textarea
                id="pf-opportunity"
                value={values.opportunity}
                onChange={(event) => set("opportunity", event.target.value)}
                placeholder="What kind of operational or software opportunity might be worth exploring?"
                rows={2}
                maxLength={3000}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="pf-notes">Internal notes</Label>
              <Textarea
                id="pf-notes"
                value={values.notes}
                onChange={(event) => set("notes", event.target.value)}
                rows={2}
                maxLength={5000}
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? "Save changes" : "Add prospect"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
