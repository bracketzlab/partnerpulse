import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, getClientIp, jsonOk, readJson, requireApiUser } from "@/lib/api";
import { prospectCreateSchema } from "@/lib/validations";
import { normalizeWebsite, normalizeEmail, extractRawEmail } from "@/lib/import/process";
import { conflict } from "@/lib/errors";
import { logActivity } from "@/lib/audit";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  buildProspectWhere,
  listProspects,
  parseProspectFilters,
  prospectListInclude,
  prospectOrderBy,
} from "@/lib/prospects/query";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const session = await requireApiUser(req);
    const filters = parseProspectFilters(req.nextUrl.searchParams);
    const page = Math.max(1, Number(req.nextUrl.searchParams.get("page") || 1) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.nextUrl.searchParams.get("pageSize") || 25) || 25));
    const result = await listProspects({
      organizationId: session.user.organizationId,
      filters,
      page,
      pageSize,
    });
    return jsonOk(result);
  } catch (error) {
    return apiError(error, req);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireApiUser(req, { mutating: true });
    const organizationId = session.user.organizationId;
    await enforceRateLimit(`user:${session.user.id}:prospects:create`, 60, 10 * 60);
    const body = prospectCreateSchema.parse(await readJson(req));

    const rawEmail = extractRawEmail(body.email);
    const emailNormalized = normalizeEmail(body.email);
    if (rawEmail && !emailNormalized) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Enter a valid email address." } },
        { status: 422 },
      );
    }
    if (emailNormalized) {
      const existing = await prisma.prospect.findUnique({
        where: { organizationId_emailNormalized: { organizationId, emailNormalized } },
        select: { id: true, companyName: true },
      });
      if (existing) {
        throw conflict(`A prospect with this email already exists (${existing.companyName}).`, { prospectId: existing.id });
      }
    }

    const prospect = await prisma.prospect.create({
      data: {
        organizationId,
        createdByUserId: session.user.id,
        companyName: body.companyName,
        contactName: body.contactName,
        decisionMakerRole: body.decisionMakerRole,
        email: rawEmail,
        emailNormalized,
        website: normalizeWebsite(body.website),
        linkedinUrl: body.linkedinUrl,
        country: body.country,
        industry: body.industry,
        companySize: body.companySize,
        opportunity: body.opportunity,
        businessEvidence: body.businessEvidence,
        researchSource: body.researchSource,
        priority: body.priority,
        notes: body.notes,
      },
    });

    await logActivity({
      organizationId,
      userId: session.user.id,
      prospectId: prospect.id,
      action: "prospect.created",
      entityType: "Prospect",
      entityId: prospect.id,
      description: `Added prospect ${prospect.companyName}.`,
      ipAddress: getClientIp(req),
    });

    return jsonOk({ prospect }, { status: 201 });
  } catch (error) {
    return apiError(error, req);
  }
}
