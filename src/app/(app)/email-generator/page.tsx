import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { getAiProvider } from "@/lib/env";
import { PageHeader } from "@/components/layout/page-header";
import { EmailGeneratorWorkspace, type GeneratorDraft, type GeneratorProspect } from "./email-generator-workspace";

export const metadata: Metadata = { title: "Email Generator" };
export const dynamic = "force-dynamic";

type Parsed = {
  draftId: string | null;
  status: "DRAFT" | "APPROVED" | "REJECTED" | null;
};

function parseParams(params: Record<string, string | string[] | undefined>): Parsed {
  const read = (key: string) => {
    const value = params[key];
    return Array.isArray(value) ? value[0] : value;
  };
  const statusRaw = (read("status") || "").toUpperCase();
  const status: Parsed["status"] = ["DRAFT", "APPROVED", "REJECTED"].includes(statusRaw)
    ? (statusRaw as Parsed["status"])
    : null;
  return { draftId: read("draft") || null, status };
}

function jsonArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export default async function EmailGeneratorPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireUser();
  const organizationId = session.user.organizationId;
  const params = parseParams(await searchParams);

  const [drafts, statusCounts, eligibleProspects, organization] = await Promise.all([
    prisma.emailDraft.findMany({
      where: {
        organizationId,
        isCurrent: true,
      },
      orderBy: { createdAt: "desc" },
      take: 200,
      include: {
        prospect: {
          select: {
            id: true,
            companyName: true,
            contactName: true,
            email: true,
            website: true,
            industry: true,
            country: true,
            priority: true,
            status: true,
          },
        },
        research: {
          select: {
            status: true,
            confidence: true,
            reasoning: true,
            missingInformation: true,
            evidence: true,
            createdAt: true,
          },
        },
      },
    }),
    prisma.emailDraft.groupBy({
      by: ["status"],
      where: { organizationId, isCurrent: true },
      _count: { _all: true },
    }),
    prisma.prospect.findMany({
      where: {
        organizationId,
        status: { in: ["READY", "RESEARCHED"] },
      },
      orderBy: [{ priority: "desc" }, { companyName: "asc" }],
      take: 500,
      select: {
        id: true,
        companyName: true,
        contactName: true,
        email: true,
        industry: true,
        country: true,
        priority: true,
        status: true,
        research: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { status: true, confidence: true, createdAt: true, completedAt: true },
        },
        drafts: {
          orderBy: { version: "desc" },
          take: 1,
          select: { id: true, status: true, version: true, style: true, isCurrent: true, subject: true },
        },
      },
    }),
    prisma.organization.findUnique({
      where: { id: organizationId },
      select: { defaultStyle: true },
    }),
  ]);

  const generatorDrafts: GeneratorDraft[] = drafts.map((draft) => ({
    id: draft.id,
    prospectId: draft.prospectId,
    companyName: draft.prospect.companyName,
    contactName: draft.prospect.contactName,
    email: draft.prospect.email,
    website: draft.prospect.website,
    industry: draft.prospect.industry,
    country: draft.prospect.country,
    priority: draft.prospect.priority,
    prospectStatus: draft.prospect.status,
    subject: draft.subject,
    body: draft.body,
    style: draft.style,
    status: draft.status,
    confidenceScore: draft.confidenceScore,
    reasoning: draft.reasoning,
    evidenceUsed: jsonArray<{ claim: string; sourceUrl?: string | null }>(draft.evidenceUsed),
    warnings: jsonArray<string>(draft.missingInfoWarnings),
    version: draft.version,
    createdAt: draft.createdAt.toISOString(),
    approvedAt: draft.approvedAt?.toISOString() ?? null,
    rejectedAt: draft.rejectedAt?.toISOString() ?? null,
    rejectionReason: draft.rejectionReason,
    model: draft.model,
    provider: draft.provider,
    research: draft.research
      ? {
          status: draft.research.status,
          confidence: draft.research.confidence,
          reasoning: draft.research.reasoning,
          missingInformation: jsonArray<string>(draft.research.missingInformation),
          evidenceCount: jsonArray<unknown>(draft.research.evidence).length,
          createdAt: draft.research.createdAt.toISOString(),
        }
      : null,
  }));

  const generatorProspects: GeneratorProspect[] = eligibleProspects
    .filter((prospect) => prospect.research[0]?.status === "COMPLETED")
    .map((prospect) => {
      const latestDraft = prospect.drafts[0] ?? null;
      return {
        id: prospect.id,
        companyName: prospect.companyName,
        contactName: prospect.contactName,
        email: prospect.email,
        industry: prospect.industry,
        country: prospect.country,
        priority: prospect.priority,
        status: prospect.status,
        researchConfidence: prospect.research[0]?.confidence ?? 0,
        researchCompletedAt: prospect.research[0]?.completedAt?.toISOString() ?? null,
        latestDraft: latestDraft
          ? {
              id: latestDraft.id,
              status: latestDraft.status,
              version: latestDraft.version,
              style: latestDraft.style,
              isCurrent: latestDraft.isCurrent,
              subject: latestDraft.subject,
            }
          : null,
      };
    });

  const counts = {
    ALL: statusCounts.reduce((sum, row) => sum + row._count._all, 0),
    DRAFT: statusCounts.find((row) => row.status === "DRAFT")?._count._all ?? 0,
    APPROVED: statusCounts.find((row) => row.status === "APPROVED")?._count._all ?? 0,
    REJECTED: statusCounts.find((row) => row.status === "REJECTED")?._count._all ?? 0,
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Human in the loop"
        title="Email Generator"
        description="Generate grounded drafts in your chosen tone, then review the evidence, warnings and confidence before approving. No email is ever sent without explicit approval."
      />
      <EmailGeneratorWorkspace
        drafts={generatorDrafts}
        counts={counts}
        eligibleProspects={generatorProspects}
        initialDraftId={params.draftId}
        statusFilter={params.status ?? "ALL"}
        defaultStyle={organization?.defaultStyle ?? "PROFESSIONAL_DIRECT"}
        aiProvider={getAiProvider()}
      />
    </div>
  );
}
