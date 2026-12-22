import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ImportWizard } from "./import-wizard";

export const metadata: Metadata = { title: "Import Data" };
export const dynamic = "force-dynamic";

export default function ImportPage() {
  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Bring your list"
        title="Import Data"
        description="Upload an Excel or CSV file. PartnerPulse auto-maps your columns, flags duplicates and missing details, and keeps custom columns intact. Rows with missing fields can still be imported and enriched later."
      />
      <ImportWizard />
    </div>
  );
}
