import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { getAiProvider, getOpenAiApiKey } from "@/lib/env";
import { PageHeader } from "@/components/layout/page-header";
import { ResearchBoard, type ResearchProspectRow } from "./research-board";

export const metadata: Metadata = { title: "AI Research" };
export const dynamic = "force-dynamic";

export default async function AiResearchPage() {
  const session = await requireUser();
  const prospects = await prisma.prospect.findMany({
    where: { organizationId: session.user.organizationId, status: { not: "ARCHIVED" } },
    orderBy: [{ lastResearchedAt: { sort: "asc", nulls: "first" } }, { createdAt: "desc" }],
    take: 500,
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
      research: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          status: true,
          confidence: true,
          needsManualReview: true,
          error: true,
          createdAt: true,
          completedAt: true,
          provider: true,
          reasoning: true,
        },
      },
    },
  });

  const rows: ResearchProspectRow[] = prospects.map((prospect) => ({
    id: prospect.id,
    companyName: prospect.companyName,
    contactName: prospect.contactName,
    email: prospect.email,
    website: prospect.website,
    industry: prospect.industry,
    country: prospect.country,
    priority: prospect.priority,
    status: prospect.status,
    latestResearch: prospect.research[0]
      ? {
          status: prospect.research[0].status,
          confidence: prospect.research[0].confidence,
          needsManualReview: prospect.research[0].needsManualReview,
          error: prospect.research[0].error,
          createdAt: prospect.research[0].createdAt.toISOString(),
          completedAt: prospect.research[0].completedAt?.toISOString() ?? null,
          provider: prospect.research[0].provider,
          reasoning: prospect.research[0].reasoning,
        }
      : null,
  }));

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Evidence first"
        title="AI Research"
        description="Research prospects from their public website and supplied notes. Only research with verifiable evidence can power email drafts — everything else is sent to manual review."
      />
      <ResearchBoard
        prospects={rows}
        provider={getAiProvider()}
        openAiConfigured={Boolean(getOpenAiApiKey())}
      />
    </div>
  );
}
