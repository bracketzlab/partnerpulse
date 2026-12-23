/**
 * PartnerPulse clean database seed.
 *
 * Run with: npm run db:seed
 *
 * Removes ALL application data from the database and seeds a single workspace
 * with one admin user. No demo prospects, campaigns, drafts, providers or
 * member accounts are created.
 *
 * Configure the seeded values with SEED_ADMIN_* / SEED_ORG_* environment
 * variables. Requires DIRECT_URL (or DATABASE_URL) for the database connection.
 */
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password";

const seedDatabaseUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
const prisma = new PrismaClient(
  seedDatabaseUrl ? { datasources: { db: { url: seedDatabaseUrl } } } : undefined,
);

const orgName = (process.env.SEED_ORG_NAME || "BracketzLab").trim();
const orgSlug = (process.env.SEED_ORG_SLUG || "bracketzlab").trim().toLowerCase();
const orgComplianceAddress = (process.env.SEED_ORG_COMPLIANCE_ADDRESS || "").trim();
const adminEmail = (process.env.SEED_ADMIN_EMAIL || "aman.sultan@bracketzlab.com").trim().toLowerCase();
const adminPassword = process.env.SEED_ADMIN_PASSWORD || "Password123!";
const adminName = (process.env.SEED_ADMIN_NAME || "Aman Sultan Baig").trim();
const adminTitle = (process.env.SEED_ADMIN_TITLE || "Founder & CEO").trim();

/** Every application table managed by Prisma. `_prisma_migrations` is left untouched. */
const APP_TABLES = [
  "ActivityLog",
  "BackgroundJob",
  "Campaign",
  "CampaignRecipient",
  "EmailAccount",
  "EmailDraft",
  "EmailEvent",
  "ImportBatch",
  "Organization",
  "Prospect",
  "ProspectResearch",
  "RateLimitCounter",
  "Session",
  "SuppressionList",
  "UnsubscribeRecord",
  "User",
  "WorkerLock",
] as const;

async function main() {
  const passwordHash = await hashPassword(adminPassword);

  // Wipe every application table in one statement (FK-safe with CASCADE) so
  // the database always ends up containing only the seeded workspace + admin.
  const truncateTargets = APP_TABLES.map((table) => `"${table}"`).join(", ");
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${truncateTargets} RESTART IDENTITY CASCADE`);

  const { org, admin } = await prisma.$transaction(async (tx) => {
    const org = await tx.organization.create({
      data: {
        name: orgName,
        slug: orgSlug,
        ...(orgComplianceAddress ? { complianceAddress: orgComplianceAddress } : {}),
      },
    });

    const admin = await tx.user.create({
      data: {
        organizationId: org.id,
        email: adminEmail,
        passwordHash,
        name: adminName,
        title: adminTitle,
        role: "SUPER_ADMIN",
      },
    });

    return { org, admin };
  });

  console.log("\nClean seed complete.");
  console.log(`  Organization: ${org.name} (${org.slug})`);
  console.log(`  Admin:        ${admin.email} — ${admin.name}, ${admin.title}`);
  console.log("  All previous application data was removed.");
  console.log("  Sign in with SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD.");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
