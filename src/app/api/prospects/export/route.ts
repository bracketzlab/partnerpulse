import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, requireApiUser } from "@/lib/api";
import { parseProspectFilters, buildProspectWhere, prospectOrderBy } from "@/lib/prospects/query";
import { toCsv } from "@/lib/import/process";
import { formatDate, formatDateTime } from "@/lib/format";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const session = await requireApiUser(req);
    const filters = parseProspectFilters(req.nextUrl.searchParams);
    const where = buildProspectWhere(session.user.organizationId, filters);

    const prospects = await prisma.prospect.findMany({
      where,
      include: {
        research: { orderBy: { createdAt: "desc" }, take: 1 },
        drafts: { where: { isCurrent: true }, orderBy: { version: "desc" }, take: 1 },
      },
      orderBy: prospectOrderBy(filters.sort),
      take: 10_000,
    });

    const customKeys = new Set<string>();
    for (const prospect of prospects) {
      if (prospect.customFields && typeof prospect.customFields === "object" && !Array.isArray(prospect.customFields)) {
        for (const key of Object.keys(prospect.customFields as Record<string, unknown>)) customKeys.add(key);
      }
    }
    const customColumns = Array.from(customKeys).sort((a, b) => a.localeCompare(b));

    const baseHeaders = [
      "Company Name",
      "Contact Name",
      "Decision Maker Role",
      "Email",
      "Website",
      "LinkedIn",
      "Country",
      "Industry",
      "Company Size",
      "Opportunity",
      "Business Evidence",
      "Research Source",
      "Priority",
      "Status",
      "Notes",
      "Latest Research Status",
      "Research Confidence",
      "Approved/Current Email Subject",
      "Draft Status",
      "Last Researched",
      "Created At",
    ];
    const headers = [...baseHeaders, ...customColumns];

    const rows = prospects.map((prospect) => {
      const research = prospect.research[0];
      const draft = prospect.drafts[0];
      const custom = (prospect.customFields && typeof prospect.customFields === "object" && !Array.isArray(prospect.customFields)
        ? (prospect.customFields as Record<string, unknown>)
        : {}) as Record<string, unknown>;
      const base = [
        prospect.companyName,
        prospect.contactName ?? "",
        prospect.decisionMakerRole ?? "",
        prospect.email ?? "",
        prospect.website ?? "",
        prospect.linkedinUrl ?? "",
        prospect.country ?? "",
        prospect.industry ?? "",
        prospect.companySize ?? "",
        prospect.opportunity ?? "",
        prospect.businessEvidence ?? "",
        prospect.researchSource ?? "",
        prospect.priority,
        prospect.status,
        prospect.notes ?? "",
        research?.status ?? "",
        research?.confidence ?? "",
        draft?.subject ?? "",
        draft?.status ?? "",
        formatDate(prospect.lastResearchedAt, ""),
        formatDateTime(prospect.createdAt, ""),
      ];
      return [...base, ...customColumns.map((key) => String(custom[key] ?? ""))];
    });

    const csv = toCsv(headers, rows);
    const filename = `partnerpulse-prospects-${formatDate(new Date()).replace(/\s+/g, "-").toLowerCase()}.csv`;
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiError(error, req);
  }
}
