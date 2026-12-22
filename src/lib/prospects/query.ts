import "server-only";
import { Prisma, type Priority, type ProspectStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type SearchParamsInput = Record<string, string | string[] | undefined> | URLSearchParams;

export function readParam(input: SearchParamsInput, key: string): string | undefined {
  if (input instanceof URLSearchParams) {
    const value = input.get(key);
    return value ?? undefined;
  }
  const value = input[key];
  if (Array.isArray(value)) return value[0];
  return value ?? undefined;
}

export interface ProspectFilters {
  q: string;
  status: string;
  priority: string;
  industry: string;
  country: string;
  sort: string;
}

const ALLOWED_STATUSES = new Set([
  "NEW",
  "RESEARCH_PENDING",
  "RESEARCHED",
  "NEEDS_REVIEW",
  "READY",
  "CONTACTED",
  "REPLIED",
  "UNSUBSCRIBED",
  "BOUNCED",
  "ARCHIVED",
]);
const ALLOWED_PRIORITIES = new Set(["HIGH", "MEDIUM", "LOW"]);

export function parseProspectFilters(input: SearchParamsInput): ProspectFilters {
  const q = (readParam(input, "q") || "").trim().slice(0, 120);
  const statusRaw = (readParam(input, "status") || "").toUpperCase();
  const priorityRaw = (readParam(input, "priority") || "").toUpperCase();
  const industry = (readParam(input, "industry") || "").trim().slice(0, 100);
  const country = (readParam(input, "country") || "").trim().slice(0, 100);
  const sortRaw = readParam(input, "sort") || "newest";
  const sort = ["newest", "oldest", "company_asc", "company_desc", "recently_researched"].includes(sortRaw)
    ? sortRaw
    : "newest";
  return {
    q,
    status: ALLOWED_STATUSES.has(statusRaw) ? statusRaw : "",
    priority: ALLOWED_PRIORITIES.has(priorityRaw) ? priorityRaw : "",
    industry,
    country,
    sort,
  };
}

export function buildProspectWhere(organizationId: string, filters: ProspectFilters): Prisma.ProspectWhereInput {
  const where: Prisma.ProspectWhereInput = { organizationId };
  if (filters.status) where.status = filters.status as ProspectStatus;
  if (filters.priority) where.priority = filters.priority as Priority;
  if (filters.industry) where.industry = { equals: filters.industry, mode: "insensitive" };
  if (filters.country) where.country = { equals: filters.country, mode: "insensitive" };
  if (filters.q) {
    where.OR = [
      { companyName: { contains: filters.q, mode: "insensitive" } },
      { contactName: { contains: filters.q, mode: "insensitive" } },
      { email: { contains: filters.q, mode: "insensitive" } },
      { website: { contains: filters.q, mode: "insensitive" } },
      { industry: { contains: filters.q, mode: "insensitive" } },
      { country: { contains: filters.q, mode: "insensitive" } },
      { decisionMakerRole: { contains: filters.q, mode: "insensitive" } },
    ];
  }
  return where;
}

export function prospectOrderBy(sort: string): Prisma.ProspectOrderByWithRelationInput[] {
  switch (sort) {
    case "oldest":
      return [{ createdAt: "asc" }];
    case "company_asc":
      return [{ companyName: "asc" }];
    case "company_desc":
      return [{ companyName: "desc" }];
    case "recently_researched":
      return [{ lastResearchedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }];
    default:
      return [{ createdAt: "desc" }];
  }
}

export const prospectListInclude = {
  research: { orderBy: { createdAt: "desc" as const }, take: 1 },
  drafts: { where: { isCurrent: true }, orderBy: { version: "desc" as const }, take: 1 },
} satisfies Prisma.ProspectInclude;

export type ProspectWithActivity = Prisma.ProspectGetPayload<{ include: typeof prospectListInclude }>;

export async function listProspects(input: {
  organizationId: string;
  filters: ProspectFilters;
  page: number;
  pageSize: number;
}) {
  const where = buildProspectWhere(input.organizationId, input.filters);
  const page = Math.max(1, input.page);
  const pageSize = Math.min(100, Math.max(1, input.pageSize));
  const [total, prospects, facets] = await Promise.all([
    prisma.prospect.count({ where }),
    prisma.prospect.findMany({
      where,
      include: prospectListInclude,
      orderBy: prospectOrderBy(input.filters.sort),
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.prospect.findMany({
      where: { organizationId: input.organizationId },
      select: { industry: true, country: true },
      distinct: ["industry", "country"],
    }),
  ]);

  const industries = Array.from(new Set(facets.map((f) => f.industry).filter((v): v is string => Boolean(v)))).sort((a, b) => a.localeCompare(b));
  const countries = Array.from(new Set(facets.map((f) => f.country).filter((v): v is string => Boolean(v)))).sort((a, b) => a.localeCompare(b));

  return {
    prospects,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    industries,
    countries,
  };
}
