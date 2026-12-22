import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { SettingsView } from "./settings-view";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await requireUser();

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        description="Manage your profile, sender & compliance identity, suppression list and integration status. Compliance details are appended to every outbound email."
      />
      <SettingsView role={session.user.role} />
    </div>
  );
}
