/**
 * PartnerPulse demo seed.
 *
 * Run with: npm run db:seed
 *
 * Re-creates the workspace identified by SEED_ORG_SLUG. Safe to re-run during
 * development: the previous workspace with the same slug is removed first.
 *
 * IMPORTANT: no fake connected sending providers are seeded. The demo Gmail
 * mailbox is deliberately marked NEEDS_REATTENTION because its authorisation
 * has expired; it exists only to explain historical completed campaigns.
 * Connect a real Gmail mailbox via OAuth or add a Resend sender in the UI.
 */
import { PrismaClient, type Prisma } from "@prisma/client";
import { encryptSecret } from "../src/lib/crypto";
import { hashPassword } from "../src/lib/password";

// Seeding runs one large interactive transaction. On Supabase, use the
// session-mode/direct connection (DIRECT_URL) when available — it works on
// IPv4 without transaction-pooler limits — and allow enough time for the
// high-latency round trips to a remote database.
const seedDatabaseUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
const prisma = new PrismaClient(
  seedDatabaseUrl ? { datasources: { db: { url: seedDatabaseUrl } } } : undefined,
);

const orgName = process.env.SEED_ORG_NAME || "BracketzLab";
const orgSlug = process.env.SEED_ORG_SLUG || "bracketzlab";
const adminEmail = (process.env.SEED_ADMIN_EMAIL || "aman@bracketzlab.com").toLowerCase();
const adminPassword = process.env.SEED_ADMIN_PASSWORD || "PartnerPulse123!";
const adminName = process.env.SEED_ADMIN_NAME || "Aman Sultan Baig";
const adminTitle = process.env.SEED_ADMIN_TITLE || "Founder & CEO";
const memberEmail = (process.env.SEED_MEMBER_EMAIL || "priya@bracketzlab.com").toLowerCase();
const memberPassword = process.env.SEED_MEMBER_PASSWORD || "PartnerPulse123!";
const memberName = process.env.SEED_MEMBER_NAME || "Priya Nair";
const memberTitle = process.env.SEED_MEMBER_TITLE || "Growth Lead";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const now = new Date();

function daysAgo(days: number, hour = 9, minute = 15): Date {
  const date = new Date(now.getTime() - days * DAY);
  date.setHours(hour, minute, 0, 0);
  return date;
}

function minutesAfter(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * MINUTE);
}

function normaliseEmail(email: string | null | undefined): string | null {
  const value = (email || "").trim().toLowerCase();
  return value || null;
}

type SeedProspect = Omit<
  Prisma.ProspectUncheckedCreateInput,
  "organizationId" | "importBatchId" | "createdAt" | "updatedAt"
> & {
  key: string;
  imported?: boolean;
  createdAt: Date;
};

const PROSPECTS: SeedProspect[] = [
  {
    key: "jatt",
    companyName: "JATT Logistics",
    contactName: "Harpreet Singh",
    decisionMakerRole: "Operations Director",
    email: "harpreet@jattlogistics.com.au",
    website: "https://www.jattlogistics.com.au",
    linkedinUrl: "https://www.linkedin.com/company/jatt-logistics",
    country: "Australia",
    industry: "Transport & Logistics",
    companySize: "51-200",
    opportunity:
      "Depot and dispatch coordination appears to run across email and phone updates between sites.",
    businessEvidence:
      "The public website lists road freight, warehousing and distribution services across depots in NSW and Victoria.",
    priority: "HIGH",
    status: "REPLIED",
    notes: "Referred by an existing client. Positive reply received; follow up next week.",
    customFields: { leadSource: "Client referral", fleetSize: "28 vehicles", depots: "2" },
    lastResearchedAt: daysAgo(11, 8, 30),
    createdAt: daysAgo(30, 10, 0),
    imported: true,
  },
  {
    key: "harbour",
    companyName: "Harbour & Co Electrical",
    contactName: "Emma Whitfield",
    decisionMakerRole: "General Manager",
    email: "emma@harbourelectrical.com.au",
    website: "https://www.harbourelectrical.com.au",
    linkedinUrl: null,
    country: "Australia",
    industry: "Electrical Contracting",
    companySize: "11-50",
    opportunity:
      "Project scheduling and job updates for residential and commercial electrical work may be handled manually.",
    businessEvidence:
      "The company website describes residential and commercial electrical services and a quote request process.",
    priority: "HIGH",
    status: "CONTACTED",
    notes: "Delivered in the Q4 campaign. No reply yet — consider a follow-up after the quarter.",
    customFields: { leadSource: "LinkedIn", region: "NSW" },
    lastResearchedAt: daysAgo(12, 11, 0),
    createdAt: daysAgo(30, 10, 5),
    imported: true,
  },
  {
    key: "southbank",
    companyName: "Southbank Fabrication",
    contactName: "Daniel Okafor",
    decisionMakerRole: "Operations Manager",
    email: "daniel@southbankfab.com.au",
    website: "https://www.southbankfab.com.au",
    linkedinUrl: null,
    country: "Australia",
    industry: "Metal Fabrication",
    companySize: "51-200",
    opportunity:
      "Custom fabrication quotes and workshop scheduling for one-off projects can be hard to track in spreadsheets.",
    businessEvidence:
      "The website shows a workshop offering custom metal fabrication and structural steel work for commercial projects.",
    priority: "MEDIUM",
    status: "BOUNCED",
    notes: "Hard bounce on the Q4 campaign email. Address suppressed automatically.",
    customFields: { leadSource: "Industry directory", region: "VIC" },
    lastResearchedAt: daysAgo(12, 14, 10),
    createdAt: daysAgo(30, 10, 10),
    imported: true,
  },
  {
    key: "coastal",
    companyName: "Coastal Dental Group",
    contactName: "Dr. Sophie Nguyen",
    decisionMakerRole: "Practice Principal",
    email: "sophie@coastaldentalgroup.com.au",
    website: "https://www.coastaldentalgroup.com.au",
    linkedinUrl: null,
    country: "Australia",
    industry: "Dental Practices",
    companySize: "11-50",
    opportunity:
      "Multi-clinic patient enquiries and appointment reminders may be split across practice locations.",
    businessEvidence:
      "The website lists multiple clinic locations and an online appointment request form.",
    priority: "MEDIUM",
    status: "UNSUBSCRIBED",
    notes: "Unsubscribed via the link in the Q4 campaign email. Do not contact again.",
    customFields: { leadSource: "Web research", region: "NSW" },
    lastResearchedAt: daysAgo(13, 9, 45),
    createdAt: daysAgo(30, 10, 15),
    imported: true,
  },
  {
    key: "apex",
    companyName: "Apex Strata Management",
    contactName: "Marcus Lee",
    decisionMakerRole: "Head of Operations",
    email: "marcus@apexstrata.com.au",
    website: "https://www.apexstrata.com.au",
    linkedinUrl: null,
    country: "Australia",
    industry: "Property Management",
    companySize: "51-200",
    opportunity:
      "Owners corporation requests and maintenance approvals may be tracked across shared inboxes.",
    businessEvidence:
      "The website outlines strata management services for residential and commercial buildings, including maintenance coordination.",
    priority: "MEDIUM",
    status: "REPLIED",
    notes: "Neutral reply: not reviewing new systems this quarter; revisit in the new year.",
    customFields: { leadSource: "LinkedIn", region: "NSW" },
    lastResearchedAt: daysAgo(12, 15, 20),
    createdAt: daysAgo(30, 10, 20),
    imported: true,
  },
  {
    key: "tasman",
    companyName: "Tasman Freight Co",
    contactName: "Olivia Brennan",
    decisionMakerRole: "Commercial Manager",
    email: "olivia@tasmanfreight.com.au",
    website: "https://www.tasmanfreight.com.au",
    linkedinUrl: null,
    country: "Australia",
    industry: "Transport & Logistics",
    companySize: "51-200",
    opportunity:
      "Customer delivery updates and proof-of-delivery records might be manually compiled.",
    businessEvidence:
      "The website describes road freight services and local delivery coverage for business customers.",
    priority: "MEDIUM",
    status: "CONTACTED",
    notes: "Delivered in the Q4 campaign.",
    customFields: { leadSource: "Client referral", region: "TAS" },
    lastResearchedAt: daysAgo(11, 12, 30),
    createdAt: daysAgo(30, 10, 25),
    imported: true,
  },
  {
    key: "vertex",
    companyName: "Vertex Civil & Concrete",
    contactName: "Lachlan Reid",
    decisionMakerRole: "Managing Director",
    email: "lachlan@vertexcivil.com.au",
    website: "https://www.vertexcivil.com.au",
    linkedinUrl: "https://www.linkedin.com/company/vertex-civil-concrete",
    country: "Australia",
    industry: "Civil Construction",
    companySize: "51-200",
    opportunity:
      "Civil project delivery and site reporting may be spread across spreadsheets and email.",
    businessEvidence:
      "The public project portfolio covers road, drainage and concrete works across Greater Sydney, and the careers page lists several site engineer roles.",
    priority: "HIGH",
    status: "READY",
    notes: "Approved and included in a draft campaign waiting for a connected sender.",
    customFields: { leadSource: "Manual research", region: "NSW" },
    lastResearchedAt: daysAgo(3, 11, 10),
    createdAt: daysAgo(6, 12, 0),
    imported: false,
  },
  {
    key: "meridian",
    companyName: "Meridian Trades Group",
    contactName: "Aisha Rahman",
    decisionMakerRole: "Operations Lead",
    email: "aisha@meridiantrades.com.au",
    website: "https://www.meridiantrades.com.au",
    linkedinUrl: null,
    country: "Australia",
    industry: "Facility Services",
    companySize: "51-200",
    opportunity:
      "Scheduling reactive and planned maintenance across multiple trades and client sites may be manual.",
    businessEvidence:
      "The website outlines commercial maintenance services across several trades, including reactive and planned works.",
    priority: "HIGH",
    status: "READY",
    notes: "Approved and included in a draft campaign waiting for a connected sender.",
    customFields: { leadSource: "LinkedIn", region: "VIC" },
    lastResearchedAt: daysAgo(3, 13, 25),
    createdAt: daysAgo(30, 10, 30),
    imported: true,
  },
  {
    key: "ironbark",
    companyName: "Ironbark Landscaping",
    contactName: "Tom McAllister",
    decisionMakerRole: "Owner",
    email: "tom@ironbarklandscaping.com.au",
    website: "https://www.ironbarklandscaping.com.au",
    linkedinUrl: null,
    country: "Australia",
    industry: "Landscaping & Horticulture",
    companySize: "11-50",
    opportunity:
      "Quote follow-ups and recurring maintenance schedules may be run from a phone and notebook.",
    businessEvidence:
      "The website shows residential and commercial landscaping projects and lists ongoing garden maintenance services.",
    priority: "MEDIUM",
    status: "READY",
    notes: "Approved and included in a draft campaign waiting for a connected sender.",
    customFields: { leadSource: "Industry directory", region: "QLD" },
    lastResearchedAt: daysAgo(4, 10, 5),
    createdAt: daysAgo(30, 10, 35),
    imported: true,
  },
  {
    key: "northern",
    companyName: "Northern Beaches Plumbing",
    contactName: null,
    decisionMakerRole: "Operations Manager",
    email: "info@northernbeachesplumbing.com.au",
    website: "https://www.northernbeachesplumbing.com.au",
    linkedinUrl: null,
    country: "Australia",
    industry: "Plumbing & HVAC",
    companySize: "11-50",
    opportunity:
      "24/7 maintenance plumbing with a small office team; job scheduling and quote follow-up are likely manual.",
    businessEvidence:
      "The website advertises 24/7 emergency plumbing across Sydney's Northern Beaches and a team of licensed plumbers.",
    priority: "MEDIUM",
    status: "RESEARCHED",
    notes: "No contact name on file — draft waits in review and greets the company team.",
    customFields: { leadSource: "Web research", region: "NSW" },
    lastResearchedAt: daysAgo(2, 15, 40),
    createdAt: daysAgo(30, 10, 40),
    imported: true,
  },
  {
    key: "kirribilli",
    companyName: "Kirribilli Property Services",
    contactName: "Rebecca Cho",
    decisionMakerRole: "Portfolio Manager",
    email: "rebecca@kirribilliproperty.com.au",
    website: "https://www.kirribilliproperty.com.au",
    linkedinUrl: null,
    country: "Australia",
    industry: "Property Management",
    companySize: "11-50",
    opportunity: null,
    businessEvidence: null,
    researchSource: null,
    priority: "LOW",
    status: "NEEDS_REVIEW",
    notes: "Public website could not be verified during research; needs manual review before any draft.",
    customFields: { leadSource: "Web research", region: "NSW" },
    lastResearchedAt: daysAgo(2, 16, 20),
    createdAt: daysAgo(30, 10, 45),
    imported: true,
  },
  {
    key: "solaris",
    companyName: "Solaris Electrical Contractors",
    contactName: "Ben Carter",
    decisionMakerRole: "Director",
    email: "ben@solariselectrical.com.au",
    website: "https://www.solariselectrical.com.au",
    linkedinUrl: null,
    country: "Australia",
    industry: "Electrical Contracting",
    companySize: "11-50",
    opportunity:
      "Commercial solar installations and electrical maintenance across regional NSW may involve complex job handovers.",
    businessEvidence:
      "The website describes commercial solar installations and electrical maintenance services for NSW customers.",
    priority: "MEDIUM",
    status: "RESEARCHED",
    notes: "Research complete. Generate a draft when ready.",
    customFields: { leadSource: "Web research", region: "NSW" },
    lastResearchedAt: daysAgo(1, 11, 55),
    createdAt: daysAgo(30, 10, 50),
    imported: true,
  },
  {
    key: "rapid",
    companyName: "Rapid Response Restoration",
    contactName: "Chloe Martin",
    decisionMakerRole: "National Operations Coordinator",
    email: "chloe@rapidresponserestoration.com.au",
    website: "https://www.rapidresponserestoration.com.au",
    linkedinUrl: null,
    country: "Australia",
    industry: "Restoration & Insurance Repairs",
    companySize: "51-200",
    opportunity: null,
    businessEvidence: null,
    priority: "MEDIUM",
    status: "NEW",
    notes: "Added manually from an industry list. Run research next.",
    customFields: { leadSource: "Manual entry", region: "National" },
    createdAt: daysAgo(1, 16, 10),
    imported: false,
  },
  {
    key: "oldharbour",
    companyName: "Old Harbour Demolition",
    contactName: "Greg Sanders",
    decisionMakerRole: "Director",
    email: "greg@oldharbourdemo.com.au",
    website: "https://www.oldharbourdemo.com.au",
    linkedinUrl: null,
    country: "Australia",
    industry: "Demolition & Civil",
    companySize: "11-50",
    opportunity: "Project site reports and waste tracking may be managed with paper forms.",
    businessEvidence:
      "The website lists demolition and site clearance projects for commercial and industrial sites.",
    priority: "LOW",
    status: "ARCHIVED",
    notes: "Archived: not a fit for this quarter. Research kept for a possible future review.",
    customFields: { leadSource: "Industry directory", region: "NSW" },
    lastResearchedAt: daysAgo(5, 14, 5),
    createdAt: daysAgo(30, 10, 55),
    imported: true,
  },
  {
    key: "bluewater",
    companyName: "Bluewater Marine Services",
    contactName: null,
    decisionMakerRole: null,
    email: "accounts@bluewatermarine.com.au",
    website: "https://www.bluewatermarine.com.au",
    linkedinUrl: null,
    country: "Australia",
    industry: "Marine Services",
    companySize: "11-50",
    opportunity: "Boat service bookings and parts ordering may be handled through phone and email.",
    businessEvidence:
      "The website outlines scheduled and emergency marine servicing at a Sydney marina.",
    priority: "LOW",
    status: "RESEARCHED",
    notes: "No individual contact identified yet.",
    customFields: { leadSource: "Web research", region: "NSW" },
    lastResearchedAt: daysAgo(4, 12, 45),
    createdAt: daysAgo(30, 11, 0),
    imported: true,
  },
];

interface SeedResearch {
  key: string;
  status: "COMPLETED" | "NEEDS_REVIEW";
  companySummary: string;
  industry: string | null;
  businessModel: string | null;
  offerings: string[];
  documentedActivities: string[];
  decisionMakerContext: string | null;
  operationalSignals: string[];
  technologyOpportunities: Array<{ area: string; rationale: string; evidence: string }>;
  bracketsLabFit: string;
  evidence: Array<{ claim: string; sourceUrl: string | null; sourceTitle: string | null }>;
  missingInformation: string[];
  confidence: number;
  needsManualReview: boolean;
  reasoning: string;
  sources: Array<{ url: string; title: string; type: "website" | "search" }>;
  createdAt: Date;
}

const RESEARCH: SeedResearch[] = [
  {
    key: "jatt",
    status: "COMPLETED",
    companySummary:
      "JATT Logistics is an Australian freight and logistics operator whose public website lists road freight, warehousing and distribution services across depots in NSW and Victoria.",
    industry: "Transport & Logistics",
    businessModel:
      "Business-to-business freight, warehousing and distribution services delivered from regional depots.",
    offerings: ["Road freight", "Warehousing", "Distribution"],
    documentedActivities: [
      "Public website lists depots in NSW and Victoria",
      "Website describes road freight and distribution services",
    ],
    decisionMakerContext:
      "Target role recorded as Operations Director; no personal details verified beyond the supplied targeting.",
    operationalSignals: ["Multi-depot operations across two states", "Combined warehousing and distribution services"],
    technologyOpportunities: [
      {
        area: "Dispatch visibility",
        rationale:
          "A multi-depot operation may benefit from a single view of dispatch and delivery status, but this is a hypothesis to test in conversation.",
        evidence: "Website lists road freight, warehousing and distribution services across depots in NSW and Victoria.",
      },
    ],
    bracketsLabFit:
      "BracketzLab builds custom operational dashboards and workflow automation for growing service businesses. A dispatch visibility conversation is worth exploring only if the team confirms coordination is painful.",
    evidence: [
      {
        claim: "JATT Logistics' website lists road freight, warehousing and distribution services across depots in NSW and Victoria.",
        sourceUrl: "https://www.jattlogistics.com.au",
        sourceTitle: "JATT Logistics",
      },
    ],
    missingInformation: ["No verified decision-maker role beyond the imported targeting field."],
    confidence: 82,
    needsManualReview: false,
    reasoning:
      "Evidence is directly grounded in the supplied company website and describes current services and locations. No operational pain points are assumed.",
    sources: [{ url: "https://www.jattlogistics.com.au", title: "JATT Logistics", type: "website" }],
    createdAt: daysAgo(11, 8, 30),
  },
  {
    key: "harbour",
    status: "COMPLETED",
    companySummary:
      "Harbour & Co Electrical is an electrical contractor whose website describes residential and commercial electrical services and a quote request process.",
    industry: "Electrical Contracting",
    businessModel: "Local electrical contracting for residential and commercial customers.",
    offerings: ["Residential electrical services", "Commercial electrical services", "Quote requests"],
    documentedActivities: [
      "Website describes residential and commercial electrical work",
      "Website includes a quote request process",
    ],
    decisionMakerContext: "Target role recorded as General Manager.",
    operationalSignals: ["Serves both residential and commercial customers"],
    technologyOpportunities: [
      {
        area: "Quote and job coordination",
        rationale:
          "A quote-to-job workflow could reduce admin effort, but the current process is unknown and should be validated first.",
        evidence: "Website describes residential and commercial electrical services and a quote request process.",
      },
    ],
    bracketsLabFit:
      "BracketzLab builds practical workflow tools for trade businesses. Worth a discovery conversation if Harbour & Co is feeling admin drag between quotes and jobs.",
    evidence: [
      {
        claim: "The company website describes residential and commercial electrical services and a quote request process.",
        sourceUrl: "https://www.harbourelectrical.com.au",
        sourceTitle: "Harbour & Co Electrical",
      },
    ],
    missingInformation: ["Current software stack and quote volumes are not publicly documented."],
    confidence: 76,
    needsManualReview: false,
    reasoning: "The website supports the services and customer segments described; no pain points are stated as fact.",
    sources: [{ url: "https://www.harbourelectrical.com.au", title: "Harbour & Co Electrical", type: "website" }],
    createdAt: daysAgo(12, 11, 0),
  },
  {
    key: "southbank",
    status: "COMPLETED",
    companySummary:
      "Southbank Fabrication operates a workshop offering custom metal fabrication and structural steel work for commercial projects, according to its public website.",
    industry: "Metal Fabrication",
    businessModel: "Custom fabrication workshop serving commercial construction and fit-out projects.",
    offerings: ["Custom metal fabrication", "Structural steel work"],
    documentedActivities: [
      "Website shows a workshop focused on custom metal fabrication",
      "Website references commercial project work",
    ],
    decisionMakerContext: "Target role recorded as Operations Manager.",
    operationalSignals: ["Project-based fabrication work"],
    technologyOpportunities: [
      {
        area: "Quote and workshop tracking",
        rationale:
          "A quote register or job tracker could help a project-based workshop, but the real bottleneck is not yet known.",
        evidence: "Website describes custom metal fabrication and structural steel work for commercial projects.",
      },
    ],
    bracketsLabFit:
      "BracketzLab can build lightweight project tracking around existing processes. Explore whether quote tracking is manual before proposing anything.",
    evidence: [
      {
        claim: "The website shows a workshop offering custom metal fabrication and structural steel work for commercial projects.",
        sourceUrl: "https://www.southbankfab.com.au",
        sourceTitle: "Southbank Fabrication",
      },
    ],
    missingInformation: ["Current quoting and scheduling tools are not publicly documented."],
    confidence: 71,
    needsManualReview: false,
    reasoning: "The brief relies on the company website for services and workshop focus. Opportunity is framed as a question.",
    sources: [{ url: "https://www.southbankfab.com.au", title: "Southbank Fabrication", type: "website" }],
    createdAt: daysAgo(12, 14, 10),
  },
  {
    key: "coastal",
    status: "COMPLETED",
    companySummary:
      "Coastal Dental Group is a dental practice group whose website lists multiple clinic locations and an online appointment request form.",
    industry: "Dental Practices",
    businessModel: "Multi-location dental practices serving local patients.",
    offerings: ["Dental care across multiple clinics", "Online appointment requests"],
    documentedActivities: ["Website lists multiple clinic locations", "Website provides an online appointment request form"],
    decisionMakerContext: "Target role recorded as Practice Principal.",
    operationalSignals: ["Multiple clinic locations"],
    technologyOpportunities: [
      {
        area: "Patient enquiry routing",
        rationale:
          "Multi-site patient enquiries could be centralised, but the practices may already have suitable systems in place.",
        evidence: "Website lists multiple clinic locations and an online appointment request form.",
      },
    ],
    bracketsLabFit:
      "BracketzLab builds custom operational software, not clinical systems. A light enquiry-routing workflow could be relevant if the group confirms it is a pain point.",
    evidence: [
      {
        claim: "The website lists multiple clinic locations and an online appointment request form.",
        sourceUrl: "https://www.coastaldentalgroup.com.au",
        sourceTitle: "Coastal Dental Group",
      },
    ],
    missingInformation: ["No public information on current practice management systems."],
    confidence: 77,
    needsManualReview: false,
    reasoning: "Only public website facts are stated; the technology angle is explicitly framed as a question.",
    sources: [{ url: "https://www.coastaldentalgroup.com.au", title: "Coastal Dental Group", type: "website" }],
    createdAt: daysAgo(13, 9, 45),
  },
  {
    key: "apex",
    status: "COMPLETED",
    companySummary:
      "Apex Strata Management provides strata management services for residential and commercial buildings, including maintenance coordination, per its website.",
    industry: "Property Management",
    businessModel: "Strata management services for owners corporations and building committees.",
    offerings: ["Strata management", "Maintenance coordination"],
    documentedActivities: [
      "Website outlines strata management services",
      "Website references coordination for residential and commercial buildings",
    ],
    decisionMakerContext: "Target role recorded as Head of Operations.",
    operationalSignals: ["Handles both residential and commercial buildings"],
    technologyOpportunities: [
      {
        area: "Maintenance request tracking",
        rationale:
          "Approvals and maintenance requests might benefit from a structured workflow, but the team may already have a suitable platform.",
        evidence: "Website outlines strata management services including maintenance coordination.",
      },
    ],
    bracketsLabFit:
      "BracketzLab builds custom workflow and portal tools. Relevant only if Apex confirms shared inboxes or manual tracking are slowing response times.",
    evidence: [
      {
        claim: "The website outlines strata management services for residential and commercial buildings, including maintenance coordination.",
        sourceUrl: "https://www.apexstrata.com.au",
        sourceTitle: "Apex Strata Management",
      },
    ],
    missingInformation: ["Current strata management software is not publicly documented."],
    confidence: 74,
    needsManualReview: false,
    reasoning: "Evidence is limited to the public website but sufficient for a cautious, question-led outreach.",
    sources: [{ url: "https://www.apexstrata.com.au", title: "Apex Strata Management", type: "website" }],
    createdAt: daysAgo(12, 15, 20),
  },
  {
    key: "tasman",
    status: "COMPLETED",
    companySummary:
      "Tasman Freight Co is a freight business whose website describes road freight services and local delivery coverage for business customers.",
    industry: "Transport & Logistics",
    businessModel: "Road freight and local delivery services for business customers.",
    offerings: ["Road freight", "Local delivery"],
    documentedActivities: ["Website describes road freight services", "Website mentions local delivery coverage"],
    decisionMakerContext: "Target role recorded as Commercial Manager.",
    operationalSignals: ["Business-to-business freight focus"],
    technologyOpportunities: [
      {
        area: "Delivery status updates",
        rationale:
          "Clear delivery updates can be valuable for freight customers, but the existing process is unknown.",
        evidence: "Website describes road freight services and local delivery coverage for business customers.",
      },
    ],
    bracketsLabFit:
      "BracketzLab could help streamline delivery updates or proof-of-delivery capture if the team says it is manual. Validate before pitching.",
    evidence: [
      {
        claim: "The website describes road freight services and local delivery coverage for business customers.",
        sourceUrl: "https://www.tasmanfreight.com.au",
        sourceTitle: "Tasman Freight Co",
      },
    ],
    missingInformation: ["No public details on customer update processes."],
    confidence: 79,
    needsManualReview: false,
    reasoning: "Services are taken directly from the website; the opportunity is a hypothesis for discovery.",
    sources: [{ url: "https://www.tasmanfreight.com.au", title: "Tasman Freight Co", type: "website" }],
    createdAt: daysAgo(11, 12, 30),
  },
  {
    key: "vertex",
    status: "COMPLETED",
    companySummary:
      "Vertex Civil & Concrete is a civil contractor whose public portfolio covers road, drainage and concrete works across Greater Sydney, and whose careers page lists several site engineer roles.",
    industry: "Civil Construction",
    businessModel: "Civil construction contracting for road, drainage and concrete projects.",
    offerings: ["Road works", "Drainage works", "Concrete works"],
    documentedActivities: [
      "Public project portfolio covers road, drainage and concrete works across Greater Sydney",
      "Careers page lists several site engineer roles",
    ],
    decisionMakerContext: "Target role recorded as Managing Director.",
    operationalSignals: ["Multiple active site engineering roles advertised", "Portfolio spans three civil work types"],
    technologyOpportunities: [
      {
        area: "Site reporting and project visibility",
        rationale:
          "With several site engineers advertised, a standardised site reporting and project overview workflow may be worth discussing, though the current tools are unknown.",
        evidence: "Careers page lists several site engineer roles while the portfolio covers road, drainage and concrete works across Greater Sydney.",
      },
    ],
    bracketsLabFit:
      "BracketzLab designs custom project dashboards and field reporting tools. A practical pilot around site reporting may suit a growing civil contractor if spreadsheet pain is confirmed.",
    evidence: [
      {
        claim: "The public project portfolio covers road, drainage and concrete works across Greater Sydney.",
        sourceUrl: "https://www.vertexcivil.com.au",
        sourceTitle: "Vertex Civil & Concrete",
      },
      {
        claim: "The careers page lists several site engineer roles.",
        sourceUrl: "https://www.vertexcivil.com.au",
        sourceTitle: "Vertex Civil & Concrete",
      },
    ],
    missingInformation: ["Current project management and site reporting tools are not publicly documented."],
    confidence: 84,
    needsManualReview: false,
    reasoning:
      "Evidence directly supports the service lines and advertised roles. No claims are made about internal systems or growth beyond the listed roles.",
    sources: [{ url: "https://www.vertexcivil.com.au", title: "Vertex Civil & Concrete", type: "website" }],
    createdAt: daysAgo(3, 11, 10),
  },
  {
    key: "meridian",
    status: "COMPLETED",
    companySummary:
      "Meridian Trades Group provides commercial maintenance services across several trades, including reactive and planned works, as described on its website.",
    industry: "Facility Services",
    businessModel: "Commercial facility maintenance covering reactive and planned works across multiple trades.",
    offerings: ["Reactive maintenance", "Planned maintenance", "Multi-trade commercial services"],
    documentedActivities: [
      "Website outlines commercial maintenance services",
      "Website references reactive and planned works across several trades",
    ],
    decisionMakerContext: "Target role recorded as Operations Lead.",
    operationalSignals: ["Coordinating multiple trades for commercial clients"],
    technologyOpportunities: [
      {
        area: "Maintenance scheduling",
        rationale:
          "Coordinating reactive and planned work across trades may be complex; a scheduling workflow could help if current tools are spreadsheets or whiteboards.",
        evidence: "Website outlines commercial maintenance services across several trades, including reactive and planned works.",
      },
    ],
    bracketsLabFit:
      "BracketzLab builds custom scheduling and operational dashboards. Worth a short conversation if Meridian confirms manual coordination between trades and sites.",
    evidence: [
      {
        claim: "The website outlines commercial maintenance services across several trades, including reactive and planned works.",
        sourceUrl: "https://www.meridiantrades.com.au",
        sourceTitle: "Meridian Trades Group",
      },
    ],
    missingInformation: ["No public information about the current scheduling system."],
    confidence: 80,
    needsManualReview: false,
    reasoning: "Uses direct website evidence about services and frames the scheduling angle as a question to explore.",
    sources: [{ url: "https://www.meridiantrades.com.au", title: "Meridian Trades Group", type: "website" }],
    createdAt: daysAgo(3, 13, 25),
  },
  {
    key: "ironbark",
    status: "COMPLETED",
    companySummary:
      "Ironbark Landscaping's website shows residential and commercial landscaping projects and lists ongoing garden maintenance services.",
    industry: "Landscaping & Horticulture",
    businessModel: "Landscaping projects plus recurring garden maintenance for residential and commercial customers.",
    offerings: ["Landscaping projects", "Garden maintenance"],
    documentedActivities: [
      "Website shows residential and commercial landscaping projects",
      "Website lists ongoing garden maintenance services",
    ],
    decisionMakerContext: "Target role recorded as Owner.",
    operationalSignals: ["Combines one-off projects with recurring maintenance"],
    technologyOpportunities: [
      {
        area: "Maintenance scheduling and quotes",
        rationale:
          "Combining projects and recurring visits can strain manual scheduling, but the team may already have a system that works.",
        evidence: "Website lists residential and commercial landscaping projects and ongoing garden maintenance services.",
      },
    ],
    bracketsLabFit:
      "BracketzLab can build simple scheduling and quote follow-up tools. Only relevant if the owner confirms admin work is eating time.",
    evidence: [
      {
        claim: "The website shows residential and commercial landscaping projects and lists ongoing garden maintenance services.",
        sourceUrl: "https://www.ironbarklandscaping.com.au",
        sourceTitle: "Ironbark Landscaping",
      },
    ],
    missingInformation: ["Current quoting and scheduling process is not publicly documented."],
    confidence: 73,
    needsManualReview: false,
    reasoning: "Evidence supports the two service types; no assumptions are made about internal operations.",
    sources: [{ url: "https://www.ironbarklandscaping.com.au", title: "Ironbark Landscaping", type: "website" }],
    createdAt: daysAgo(4, 10, 5),
  },
  {
    key: "northern",
    status: "COMPLETED",
    companySummary:
      "Northern Beaches Plumbing advertises 24/7 emergency plumbing across Sydney's Northern Beaches and a team of licensed plumbers on its website.",
    industry: "Plumbing & HVAC",
    businessModel: "Emergency and general plumbing services for local residential and commercial customers.",
    offerings: ["24/7 emergency plumbing", "Licensed plumbing services"],
    documentedActivities: [
      "Website advertises 24/7 emergency plumbing across Sydney's Northern Beaches",
      "Website references a team of licensed plumbers",
    ],
    decisionMakerContext: "No contact name verified; target role recorded as Operations Manager.",
    operationalSignals: ["24/7 emergency service coverage"],
    technologyOpportunities: [
      {
        area: "After-hours job intake",
        rationale:
          "A 24/7 service may benefit from structured job intake and dispatch, but the current phone and software setup is unknown.",
        evidence: "Website advertises 24/7 emergency plumbing across Sydney's Northern Beaches.",
      },
    ],
    bracketsLabFit:
      "BracketzLab builds practical workflow tools for trade teams. Relevant if after-hours intake and quote follow-up are confirmed as admin headaches.",
    evidence: [
      {
        claim: "The website advertises 24/7 emergency plumbing across Sydney's Northern Beaches and a team of licensed plumbers.",
        sourceUrl: "https://www.northernbeachesplumbing.com.au",
        sourceTitle: "Northern Beaches Plumbing",
      },
    ],
    missingInformation: [
      "No verified contact name; outreach should greet the company team.",
      "Current job management tools are not publicly documented.",
    ],
    confidence: 72,
    needsManualReview: false,
    reasoning: "Service details are directly from the public website. The missing contact name is carried forward as a review warning.",
    sources: [
      { url: "https://www.northernbeachesplumbing.com.au", title: "Northern Beaches Plumbing", type: "website" },
    ],
    createdAt: daysAgo(2, 15, 40),
  },
  {
    key: "kirribilli",
    status: "NEEDS_REVIEW",
    companySummary:
      "Not enough independently verifiable public information was collected to summarise Kirribilli Property Services reliably.",
    industry: "Property Management",
    businessModel: null,
    offerings: [],
    documentedActivities: [],
    decisionMakerContext: "Target role recorded as Portfolio Manager; not independently verified.",
    operationalSignals: [],
    technologyOpportunities: [],
    bracketsLabFit: "",
    evidence: [],
    missingInformation: [
      "No independently verifiable evidence was collected; manual review is required.",
      "Company website could not be fetched during research.",
      "Add a working website or verified research source, then rerun research.",
    ],
    confidence: 18,
    needsManualReview: true,
    reasoning:
      "Research could not access usable public source material, so PartnerPulse is flagging the record for manual review instead of generating unsupported personalisation.",
    sources: [],
    createdAt: daysAgo(2, 16, 20),
  },
  {
    key: "solaris",
    status: "COMPLETED",
    companySummary:
      "Solaris Electrical Contractors describes commercial solar installations and electrical maintenance services for NSW customers on its website.",
    industry: "Electrical Contracting",
    businessModel: "Electrical contracting focused on commercial solar and maintenance.",
    offerings: ["Commercial solar installations", "Electrical maintenance"],
    documentedActivities: [
      "Website describes commercial solar installations",
      "Website describes electrical maintenance services for NSW customers",
    ],
    decisionMakerContext: "Target role recorded as Director.",
    operationalSignals: ["Works across installation projects and ongoing maintenance"],
    technologyOpportunities: [
      {
        area: "Installation-to-maintenance handover",
        rationale:
          "Projects that move into ongoing maintenance can create handover admin, but the current process is not documented.",
        evidence: "Website describes commercial solar installations and electrical maintenance services for NSW customers.",
      },
    ],
    bracketsLabFit:
      "BracketzLab builds custom job and handover workflows. Explore whether project handovers are tracked manually before suggesting a build.",
    evidence: [
      {
        claim: "The website describes commercial solar installations and electrical maintenance services for NSW customers.",
        sourceUrl: "https://www.solariselectrical.com.au",
        sourceTitle: "Solaris Electrical Contractors",
      },
    ],
    missingInformation: ["No public details about how installations are handed over to the maintenance team."],
    confidence: 70,
    needsManualReview: false,
    reasoning: "Evidence is limited to a single website source but is sufficient to support careful, question-led outreach.",
    sources: [
      { url: "https://www.solariselectrical.com.au", title: "Solaris Electrical Contractors", type: "website" },
    ],
    createdAt: daysAgo(1, 11, 55),
  },
  {
    key: "oldharbour",
    status: "COMPLETED",
    companySummary:
      "Old Harbour Demolition's website lists demolition and site clearance projects for commercial and industrial sites.",
    industry: "Demolition & Civil",
    businessModel: "Demolition and site clearance contractor for commercial and industrial projects.",
    offerings: ["Demolition", "Site clearance"],
    documentedActivities: [
      "Website lists demolition and site clearance projects",
      "Projects are described for commercial and industrial sites",
    ],
    decisionMakerContext: "Target role recorded as Director.",
    operationalSignals: ["Commercial and industrial project focus"],
    technologyOpportunities: [
      {
        area: "Site report capture",
        rationale: "Field reporting could be digitised, but no information suggests the company is looking for this.",
        evidence: "Website lists demolition and site clearance projects for commercial and industrial sites.",
      },
    ],
    bracketsLabFit:
      "Low priority this quarter; keep the research on file for a future review.",
    evidence: [
      {
        claim: "The website lists demolition and site clearance projects for commercial and industrial sites.",
        sourceUrl: "https://www.oldharbourdemo.com.au",
        sourceTitle: "Old Harbour Demolition",
      },
    ],
    missingInformation: ["No verified information about current field reporting processes."],
    confidence: 68,
    needsManualReview: false,
    reasoning: "Limited but direct website evidence; fits the low-priority archive decision.",
    sources: [{ url: "https://www.oldharbourdemo.com.au", title: "Old Harbour Demolition", type: "website" }],
    createdAt: daysAgo(5, 14, 5),
  },
  {
    key: "bluewater",
    status: "COMPLETED",
    companySummary:
      "Bluewater Marine Services outlines scheduled and emergency marine servicing at a Sydney marina on its website.",
    industry: "Marine Services",
    businessModel: "Marine servicing for boat owners from a Sydney marina.",
    offerings: ["Scheduled marine servicing", "Emergency marine servicing"],
    documentedActivities: [
      "Website outlines scheduled and emergency marine servicing",
      "Website references a Sydney marina location",
    ],
    decisionMakerContext: "No contact name or role verified.",
    operationalSignals: ["Combines scheduled and emergency service work"],
    technologyOpportunities: [
      {
        area: "Service booking and parts tracking",
        rationale:
          "Scheduled and emergency jobs can create booking and parts admin, but the current process is unknown.",
        evidence: "Website outlines scheduled and emergency marine servicing at a Sydney marina.",
      },
    ],
    bracketsLabFit:
      "BracketzLab could build a simple booking or parts tracker if the team confirms a need. Contact name is still missing.",
    evidence: [
      {
        claim: "The website outlines scheduled and emergency marine servicing at a Sydney marina.",
        sourceUrl: "https://www.bluewatermarine.com.au",
        sourceTitle: "Bluewater Marine Services",
      },
    ],
    missingInformation: [
      "No verified contact name; outreach should greet the company team.",
      "No decision-maker role was supplied.",
      "Current booking and parts processes are not publicly documented.",
    ],
    confidence: 67,
    needsManualReview: false,
    reasoning: "Website evidence supports the services described; contact details need manual enrichment before outreach.",
    sources: [{ url: "https://www.bluewatermarine.com.au", title: "Bluewater Marine Services", type: "website" }],
    createdAt: daysAgo(4, 12, 45),
  },
];

interface SeedDraft {
  key: string;
  subject: string;
  body: string;
  style: "PROFESSIONAL_DIRECT" | "CONSULTATIVE" | "SHORT_CONVERSATIONAL";
  status: "DRAFT" | "APPROVED" | "REJECTED";
  confidenceScore: number;
  reasoning: string;
  evidenceUsed: Array<{ claim: string; sourceUrl: string | null }>;
  missingInformationWarnings: string[];
  isCurrent?: boolean;
  version?: number;
  createdAt: Date;
  approvedAt?: Date;
  rejectedAt?: Date;
  rejectionReason?: string;
}

const SIGNATURE = "Aman\nFounder & CEO, BracketzLab";

const DRAFTS: SeedDraft[] = [
  {
    key: "jatt",
    subject: "Dispatch visibility across JATT Logistics' depots",
    body: `Hi Harpreet,

I came across JATT Logistics' website and saw that you cover road freight, warehousing and distribution from depots in both NSW and Victoria. Keeping dispatch and customer updates aligned across a footprint like that can take a lot of coordination.

At BracketzLab we design and build custom operations software, such as a single dispatch board that shows depot and delivery status in one place. I'm not assuming that's a gap for you — I just thought it might be worth a short conversation if depot coordination is on your radar.

Would a 15-minute call next week be useful?

${SIGNATURE}`,
    style: "PROFESSIONAL_DIRECT",
    status: "APPROVED",
    confidenceScore: 86,
    reasoning:
      "Grounded in the public website listing road freight, warehousing and distribution across NSW and Victorian depots. The software idea is framed as a question rather than an assumed problem.",
    evidenceUsed: [
      {
        claim: "JATT Logistics' website lists road freight, warehousing and distribution services across depots in NSW and Victoria.",
        sourceUrl: "https://www.jattlogistics.com.au",
      },
    ],
    missingInformationWarnings: ["No verified information about how dispatch is currently coordinated."],
    version: 1,
    isCurrent: false,
    createdAt: daysAgo(11, 9, 10),
    rejectedAt: daysAgo(11, 9, 40),
    rejectionReason: "Superseded: earlier draft was too generic about warehousing; refined to reference the multi-state depot footprint.",
  },
  {
    key: "jatt",
    subject: "Dispatch visibility across JATT Logistics' depots",
    body: `Hi Harpreet,

I came across JATT Logistics' website and saw that you cover road freight, warehousing and distribution from depots in both NSW and Victoria. Keeping dispatch and customer updates aligned across a footprint like that can take a lot of coordination.

At BracketzLab we design and build custom operations software, such as a single dispatch board that shows depot and delivery status in one place. I'm not assuming that's a gap for you — I just thought it might be worth a short conversation if depot coordination is on your radar.

Would a 15-minute call next week be useful?

${SIGNATURE}`,
    style: "PROFESSIONAL_DIRECT",
    status: "APPROVED",
    confidenceScore: 86,
    reasoning:
      "Final approved version. Grounded in the public website listing road freight, warehousing and distribution across NSW and Victorian depots. The software angle is an invitation to talk, not an assumed pain point.",
    evidenceUsed: [
      {
        claim: "JATT Logistics' website lists road freight, warehousing and distribution services across depots in NSW and Victoria.",
        sourceUrl: "https://www.jattlogistics.com.au",
      },
    ],
    missingInformationWarnings: ["No verified information about how dispatch is currently coordinated."],
    version: 2,
    isCurrent: true,
    createdAt: daysAgo(11, 9, 55),
    approvedAt: daysAgo(11, 10, 20),
  },
  {
    key: "harbour",
    subject: "A question about Harbour & Co Electrical's project coordination",
    body: `Hi Emma,

I was looking through Harbour & Co Electrical's website and noticed you handle both residential and commercial electrical work, with quotes coming in through the site. I imagine that keeping quotes and job details tidy across those two customer types can get busy.

I'm with BracketzLab — we partner with trade businesses to design and build practical software, like a simple quote-and-job tracker that fits how your team already works. I don't know whether that's something you need; it's just a conversation I'd be glad to have if admin coordination is taking up time.

If it's useful, I'd welcome a short chat to hear how things run at the moment.

Best,
${SIGNATURE}`,
    style: "CONSULTATIVE",
    status: "APPROVED",
    confidenceScore: 80,
    reasoning:
      "Uses the website's stated residential/commercial services and quote request process, then asks about coordination rather than asserting a problem.",
    evidenceUsed: [
      {
        claim: "The company website describes residential and commercial electrical services and a quote request process.",
        sourceUrl: "https://www.harbourelectrical.com.au",
      },
    ],
    missingInformationWarnings: ["Current quoting tools and job volumes are unknown."],
    createdAt: daysAgo(12, 11, 30),
    approvedAt: daysAgo(12, 12, 0),
  },
  {
    key: "southbank",
    subject: "Quote tracking for commercial fabrication projects",
    body: `Hi Daniel,

I had a look at Southbank Fabrication's website and saw that your workshop handles custom metal fabrication and structural steel work for commercial projects. With project-based work like that, keeping quotes and workshop progress easy to see across the team can be a real juggling act.

BracketzLab builds practical custom software for businesses like yours — for example a simple quote and job tracker. I'm not suggesting that you have a problem with your current setup; I'd just be interested to hear how quoting and scheduling work for you today.

Would you be open to a brief call in the next week or two?

${SIGNATURE}`,
    style: "PROFESSIONAL_DIRECT",
    status: "APPROVED",
    confidenceScore: 76,
    reasoning: "Direct but cautious. Grounded in the website's stated custom fabrication and structural steel work for commercial projects.",
    evidenceUsed: [
      {
        claim: "The website shows a workshop offering custom metal fabrication and structural steel work for commercial projects.",
        sourceUrl: "https://www.southbankfab.com.au",
      },
    ],
    missingInformationWarnings: ["Current quoting and workshop scheduling tools are unknown."],
    createdAt: daysAgo(12, 14, 40),
    approvedAt: daysAgo(12, 15, 5),
  },
  {
    key: "coastal",
    subject: "Quick question about your clinics' enquiry flow",
    body: `Hi Sophie,

Saw on Coastal Dental Group's website that you run several clinic locations and take appointment requests online. Keeping enquiries and scheduling tidy across multiple clinics can be a lot of moving parts.

We're BracketzLab — we build simple custom tools for growing teams. I don't know if enquiry flow is a pain point for you, but if it is, I'd be happy to compare notes for 10 minutes.

Worth a quick chat?

${SIGNATURE}`,
    style: "SHORT_CONVERSATIONAL",
    status: "APPROVED",
    confidenceScore: 81,
    reasoning:
      "Short and human, using only the website's stated clinic locations and online appointment requests. No clinical or patient claims are made.",
    evidenceUsed: [
      {
        claim: "The website lists multiple clinic locations and an online appointment request form.",
        sourceUrl: "https://www.coastaldentalgroup.com.au",
      },
    ],
    missingInformationWarnings: ["Current enquiry handling and practice management systems are unknown."],
    createdAt: daysAgo(13, 10, 10),
    approvedAt: daysAgo(13, 10, 35),
  },
  {
    key: "apex",
    subject: "How Apex Strata coordinates maintenance requests",
    body: `Hi Marcus,

I was reading through Apex Strata Management's website and saw that you look after strata management for both residential and commercial buildings, including maintenance coordination. I imagine that keeping owners, committees and trades aligned across a portfolio involves a steady stream of requests.

I work with BracketzLab, where we design custom operational tools with clients rather than selling off-the-shelf software. A common starting point is a clearer way to track and route maintenance requests, but I'd first want to understand how your team handles it today.

If you're open to it, I'd enjoy a short conversation to hear what works well and what doesn't.

Warm regards,
${SIGNATURE}`,
    style: "CONSULTATIVE",
    status: "APPROVED",
    confidenceScore: 79,
    reasoning: "Consultative framing anchored in the website's stated strata services and maintenance coordination.",
    evidenceUsed: [
      {
        claim: "The website outlines strata management services for residential and commercial buildings, including maintenance coordination.",
        sourceUrl: "https://www.apexstrata.com.au",
      },
    ],
    missingInformationWarnings: ["Current strata management platform is not publicly documented."],
    createdAt: daysAgo(12, 15, 45),
    approvedAt: daysAgo(12, 16, 10),
  },
  {
    key: "tasman",
    subject: "Delivery updates across Tasman Freight's local runs",
    body: `Hi Olivia,

I came across Tasman Freight Co's website and saw that you provide road freight and local delivery coverage for business customers. Keeping customers updated on delivery status across local runs can be a lot of manual back-and-forth.

BracketzLab designs and builds custom operations tools — for instance, a simple delivery status board or proof-of-delivery capture flow. I'm not assuming that's something you're looking to change; I just thought it might be worth a quick conversation if delivery updates are handled manually today.

Would a 15-minute call be worthwhile?

${SIGNATURE}`,
    style: "PROFESSIONAL_DIRECT",
    status: "APPROVED",
    confidenceScore: 82,
    reasoning: "Grounded in the website's road freight and local delivery coverage; the delivery update idea is presented conditionally.",
    evidenceUsed: [
      {
        claim: "The website describes road freight services and local delivery coverage for business customers.",
        sourceUrl: "https://www.tasmanfreight.com.au",
      },
    ],
    missingInformationWarnings: ["No public details on current customer update processes."],
    createdAt: daysAgo(11, 13, 0),
    approvedAt: daysAgo(11, 13, 25),
  },
  {
    key: "vertex",
    subject: "Site reporting as Vertex takes on more engineers",
    body: `Hi Lachlan,

I had a look at Vertex Civil & Concrete's website and saw your portfolio covers road, drainage and concrete works across Greater Sydney — and that your careers page currently lists several site engineer roles. Bringing more site engineers on board often makes it harder to keep project and site reporting consistent across the team.

At BracketzLab we design custom project dashboards and field reporting tools around how a contractor already works. I'm not assuming you have a reporting problem; it's simply an area we've helped similar teams bring into one place.

Would you be open to a 15-minute conversation to compare notes on how site reporting is handled today?

${SIGNATURE}`,
    style: "PROFESSIONAL_DIRECT",
    status: "APPROVED",
    confidenceScore: 87,
    reasoning:
      "References only the portfolio scope and currently advertised site engineer roles from the website. Connects to a possible reporting need as a question, not a claim.",
    evidenceUsed: [
      {
        claim: "The public project portfolio covers road, drainage and concrete works across Greater Sydney.",
        sourceUrl: "https://www.vertexcivil.com.au",
      },
      {
        claim: "The careers page lists several site engineer roles.",
        sourceUrl: "https://www.vertexcivil.com.au",
      },
    ],
    missingInformationWarnings: ["Current project management and site reporting tools are unknown."],
    createdAt: daysAgo(3, 11, 40),
    approvedAt: daysAgo(3, 12, 5),
  },
  {
    key: "meridian",
    subject: "Coordinating reactive and planned works across Meridian's trades",
    body: `Hi Aisha,

I was reading Meridian Trades Group's website and noticed that you cover commercial maintenance across several trades, including both reactive and planned works. That mix usually means a lot of coordination between clients, sites and tradespeople.

I'm with BracketzLab, where we build custom scheduling and operations tools alongside our clients. One area that often comes up is having a single view of reactive and planned jobs across trades. I don't know whether that's a challenge for your team, but I'd value hearing how you coordinate it today.

Would a short call be useful?

Kind regards,
${SIGNATURE}`,
    style: "CONSULTATIVE",
    status: "APPROVED",
    confidenceScore: 83,
    reasoning: "Uses the website's stated commercial maintenance services and frames scheduling as an exploratory question.",
    evidenceUsed: [
      {
        claim: "The website outlines commercial maintenance services across several trades, including reactive and planned works.",
        sourceUrl: "https://www.meridiantrades.com.au",
      },
    ],
    missingInformationWarnings: ["No public information about the current scheduling system."],
    createdAt: daysAgo(3, 13, 55),
    approvedAt: daysAgo(3, 14, 20),
  },
  {
    key: "ironbark",
    subject: "Quick question about Ironbark's maintenance schedule",
    body: `Hi Tom,

Noticed on Ironbark Landscaping's website that you handle both project work and ongoing garden maintenance for homes and businesses. Juggling projects with recurring visits usually means a fair bit of scheduling.

We're BracketzLab — we build simple custom tools for trade teams. Not sure if scheduling is a headache for you, but if it is, I'd be happy to chat for 10 minutes.

Interested?

${SIGNATURE}`,
    style: "SHORT_CONVERSATIONAL",
    status: "APPROVED",
    confidenceScore: 75,
    reasoning: "Short and specific, referencing the website's stated projects and recurring maintenance services.",
    evidenceUsed: [
      {
        claim: "The website shows residential and commercial landscaping projects and lists ongoing garden maintenance services.",
        sourceUrl: "https://www.ironbarklandscaping.com.au",
      },
    ],
    missingInformationWarnings: ["Current quoting and scheduling process is unknown."],
    createdAt: daysAgo(4, 10, 35),
    approvedAt: daysAgo(4, 11, 0),
  },
  {
    key: "northern",
    subject: "After-hours plumbing job intake at Northern Beaches Plumbing",
    body: `Hello Northern Beaches Plumbing Team,

I was looking at your website and saw that you offer 24/7 emergency plumbing across Sydney's Northern Beaches with a team of licensed plumbers. Running around-the-clock service usually means plenty of incoming jobs to triage and track.

BracketzLab designs custom workflow tools for businesses like yours — for example, a simple job intake and dispatch view. I'm not assuming your current setup is a problem; I just thought it might be worth a conversation if after-hours coordination could be smoother.

Would you be open to a short call next week?

${SIGNATURE}`,
    style: "PROFESSIONAL_DIRECT",
    status: "DRAFT",
    confidenceScore: 76,
    reasoning:
      "Uses the website's advertised 24/7 emergency plumbing coverage. Greets the company team because no verified contact name is on file.",
    evidenceUsed: [
      {
        claim: "The website advertises 24/7 emergency plumbing across Sydney's Northern Beaches and a team of licensed plumbers.",
        sourceUrl: "https://www.northernbeachesplumbing.com.au",
      },
    ],
    missingInformationWarnings: [
      "No verified contact name; the email greets the company team.",
      "Current job management tools are unknown.",
    ],
    createdAt: daysAgo(2, 16, 0),
  },
];

async function main() {
  const [adminHash, memberHash] = await Promise.all([hashPassword(adminPassword), hashPassword(memberPassword)]);

  const existing = await prisma.organization.findUnique({ where: { slug: orgSlug }, select: { id: true } });
  if (existing) {
    await prisma.organization.delete({ where: { id: existing.id } });
  }

  const summary = await prisma.$transaction(
    async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: orgName,
          slug: orgSlug,
          senderCompanyName: "BracketzLab",
          complianceAddress: "BracketzLab Pty Ltd, Level 1, 123 George Street, Sydney NSW 2000, Australia",
          supportEmail: "hello@bracketzlab.com",
          website: "https://bracketzlab.com",
          defaultStyle: "PROFESSIONAL_DIRECT",
          timezone: "Australia/Sydney",
          calendarLink: "https://cal.com/bracketzlab/intro",
          createdAt: daysAgo(34, 9, 0),
        },
      });

      const admin = await tx.user.create({
        data: {
          organizationId: org.id,
          email: adminEmail,
          passwordHash: adminHash,
          name: adminName,
          title: adminTitle,
          role: "ADMIN",
          lastLoginAt: daysAgo(0, 8, 30),
          createdAt: daysAgo(34, 9, 5),
        },
      });
      const member = await tx.user.create({
        data: {
          organizationId: org.id,
          email: memberEmail,
          passwordHash: memberHash,
          name: memberName,
          title: memberTitle,
          role: "MEMBER",
          lastLoginAt: daysAgo(1, 10, 0),
          createdAt: daysAgo(30, 9, 0),
        },
      });

      // Demo Gmail account: deliberately NOT connected. It exists only to give the
      // historical completed campaign a sender. Real accounts connect via OAuth or Resend.
      const gmailAccount = await tx.emailAccount.create({
        data: {
          organizationId: org.id,
          provider: "GMAIL",
          email: adminEmail,
          displayName: `${adminName.split(" ")[0]} at BracketzLab`,
          status: "NEEDS_REATTENTION",
          isDefault: false,
          credentialsEncrypted: encryptSecret(
            JSON.stringify({
              accessToken: "demo-expired-access-token",
              refreshToken: "demo-revoked-refresh-token",
              tokenExpiry: daysAgo(2, 9, 0).toISOString(),
              tokenType: "Bearer",
              scope: "openid email https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.readonly",
              email: adminEmail,
            }),
          ),
          scopes: [
            "openid",
            "email",
            "https://www.googleapis.com/auth/gmail.send",
            "https://www.googleapis.com/auth/gmail.readonly",
          ],
          dailyLimit: 30,
          hourlyLimit: 10,
          minIntervalSeconds: 90,
          lastSyncAt: daysAgo(11, 18, 0),
          lastError:
            "Gmail authorisation has expired or was revoked. Reconnect this mailbox before sending new campaigns.",
          createdByUserId: admin.id,
          createdAt: daysAgo(20, 9, 0),
          updatedAt: daysAgo(5, 17, 30),
        },
      });

      const importBatch = await tx.importBatch.create({
        data: {
          organizationId: org.id,
          userId: admin.id,
          filename: "bracketzlab_outbound_prospects_q4.xlsx",
          fileType: "xlsx",
          totalRows: 16,
          importedRows: 13,
          duplicateRows: 2,
          invalidRows: 1,
          status: "PARTIAL",
          mapping: {
            companyName: "Company",
            contactName: "Contact Name",
            decisionMakerRole: "Role",
            email: "Email",
            website: "Website",
            country: "Country",
            industry: "Industry",
            companySize: "Company Size",
            opportunity: "Opportunity Notes",
            businessEvidence: "Business Evidence",
            priority: "Priority",
            leadSource: "Lead Source",
            region: "Region",
          },
          createdAt: daysAgo(16, 14, 0),
        },
      });

      // Prospects
      const prospectIdByKey = new Map<string, string>();
      for (const item of PROSPECTS) {
        const { key, imported, createdAt, ...rest } = item;
        const prospect = await tx.prospect.create({
          data: {
            ...rest,
            emailNormalized: normaliseEmail(item.email as string | null | undefined),
            organizationId: org.id,
            importBatchId: imported ? importBatch.id : null,
            createdAt,
            updatedAt: item.lastResearchedAt ?? createdAt,
          },
          select: { id: true },
        });
        prospectIdByKey.set(key, prospect.id);
      }

      // Research
      const researchIdByKey = new Map<string, string>();
      for (const item of RESEARCH) {
        const prospectId = prospectIdByKey.get(item.key);
        if (!prospectId) throw new Error(`Missing prospect for research ${item.key}`);
        const record = await tx.prospectResearch.create({
          data: {
            organizationId: org.id,
            prospectId,
            status: item.status,
            companySummary: item.companySummary,
            industry: item.industry,
            businessModel: item.businessModel,
            offerings: item.offerings,
            documentedActivities: item.documentedActivities,
            decisionMakerContext: item.decisionMakerContext,
            operationalSignals: item.operationalSignals,
            technologyOpportunities: item.technologyOpportunities,
            bracketsLabFit: item.bracketsLabFit,
            evidence: item.evidence,
            missingInformation: item.missingInformation,
            confidence: item.confidence,
            needsManualReview: item.needsManualReview,
            reasoning: item.reasoning,
            sources: item.sources,
            model: "mock-extractive-v1",
            provider: "mock",
            researchedByUserId: item.status === "NEEDS_REVIEW" ? member.id : admin.id,
            createdAt: item.createdAt,
            updatedAt: minutesAfter(item.createdAt, 2),
            completedAt: minutesAfter(item.createdAt, 2),
          },
          select: { id: true },
        });
        researchIdByKey.set(item.key, record.id);
      }

      // Drafts (including one rejected earlier version for JATT)
      const currentApprovedDraftByKey = new Map<string, { id: string; subject: string; body: string }>();
      for (const item of DRAFTS) {
        const prospectId = prospectIdByKey.get(item.key);
        if (!prospectId) throw new Error(`Missing prospect for draft ${item.key}`);
        const researchId = researchIdByKey.get(item.key) ?? null;
        const draft = await tx.emailDraft.create({
          data: {
            organizationId: org.id,
            prospectId,
            researchId,
            subject: item.subject,
            body: item.body,
            style: item.style,
            status: item.status,
            confidenceScore: item.confidenceScore,
            reasoning: item.reasoning,
            evidenceUsed: item.evidenceUsed,
            missingInfoWarnings: item.missingInformationWarnings,
            model: "mock-extractive-v1",
            provider: "mock",
            version: item.version ?? 1,
            isCurrent: item.isCurrent ?? true,
            generatedByUserId: item.key === "jatt" && item.status === "REJECTED" ? member.id : admin.id,
            approvedByUserId: item.status === "APPROVED" ? admin.id : null,
            approvedAt: item.approvedAt ?? null,
            rejectedAt: item.rejectedAt ?? null,
            rejectionReason: item.rejectionReason ?? null,
            createdAt: item.createdAt,
            updatedAt: item.approvedAt ?? item.rejectedAt ?? item.createdAt,
          },
          select: { id: true, subject: true, body: true },
        });
        if ((item.isCurrent ?? true) && item.status === "APPROVED") {
          currentApprovedDraftByKey.set(item.key, draft);
        }
      }

      // Historical completed campaign using the expired demo Gmail account.
      const campaign1SentBase = daysAgo(10, 9, 15);
      const campaign1 = await tx.campaign.create({
        data: {
          organizationId: org.id,
          name: "Q4 Logistics & Trades Outbound",
          description:
            "Historical completed outreach to logistics, trades and property services prospects. Sent from the demo Gmail mailbox before its authorisation expired.",
          status: "COMPLETED",
          emailAccountId: gmailAccount.id,
          createdByUserId: admin.id,
          startAt: daysAgo(12, 9, 0),
          lastSentAt: daysAgo(5, 9, 20),
          completedAt: daysAgo(5, 9, 25),
          dailyLimit: 30,
          hourlyLimit: 10,
          minIntervalSeconds: 90,
          createdAt: daysAgo(13, 10, 0),
          updatedAt: daysAgo(5, 9, 25),
        },
      });

      const campaign1Recipients: Array<{
        key: string;
        status: Prisma.CampaignRecipientUncheckedCreateInput["status"];
        sentAt: Date;
        deliveredAt?: Date;
        bouncedAt?: Date;
        repliedAt?: Date;
        replySentiment?: Prisma.CampaignRecipientUncheckedCreateInput["replySentiment"];
        replyExcerpt?: string;
        failureReason?: string;
        providerMessageId: string;
        providerThreadId?: string;
      }> = [
        {
          key: "jatt",
          status: "REPLIED",
          sentAt: campaign1SentBase,
          deliveredAt: minutesAfter(campaign1SentBase, 1),
          repliedAt: daysAgo(9, 11, 42),
          replySentiment: "POSITIVE",
          replyExcerpt:
            "Thanks Aman — we're reviewing dispatch tools next month. Can you send a couple of times that work for a call?",
          providerMessageId: "gmail-demo-jatt-001",
          providerThreadId: "gmail-demo-thread-jatt",
        },
        {
          key: "harbour",
          status: "DELIVERED",
          sentAt: minutesAfter(campaign1SentBase, 25 * HOUR),
          deliveredAt: minutesAfter(campaign1SentBase, 25 * HOUR + 1),
          providerMessageId: "gmail-demo-harbour-001",
          providerThreadId: "gmail-demo-thread-harbour",
        },
        {
          key: "southbank",
          status: "BOUNCED",
          sentAt: minutesAfter(campaign1SentBase, 25 * HOUR + 4 * MINUTE),
          bouncedAt: minutesAfter(campaign1SentBase, 25 * HOUR + 5 * MINUTE),
          failureReason: "Hard bounce (550 5.1.1): recipient mailbox unavailable. Address suppressed automatically.",
          providerMessageId: "gmail-demo-southbank-001",
        },
        {
          key: "coastal",
          status: "UNSUBSCRIBED",
          sentAt: minutesAfter(campaign1SentBase, 2 * DAY + 8 * MINUTE),
          deliveredAt: minutesAfter(campaign1SentBase, 2 * DAY + 9 * MINUTE),
          providerMessageId: "gmail-demo-coastal-001",
          providerThreadId: "gmail-demo-thread-coastal",
        },
        {
          key: "apex",
          status: "REPLIED",
          sentAt: minutesAfter(campaign1SentBase, 3 * DAY + 12 * MINUTE),
          deliveredAt: minutesAfter(campaign1SentBase, 3 * DAY + 13 * MINUTE),
          repliedAt: daysAgo(6, 14, 5),
          replySentiment: "NEUTRAL",
          replyExcerpt:
            "Thanks for reaching out. We're not looking at new systems this quarter, but feel free to check back in the new year.",
          providerMessageId: "gmail-demo-apex-001",
          providerThreadId: "gmail-demo-thread-apex",
        },
        {
          key: "tasman",
          status: "DELIVERED",
          sentAt: daysAgo(5, 9, 20),
          deliveredAt: daysAgo(5, 9, 21),
          providerMessageId: "gmail-demo-tasman-001",
          providerThreadId: "gmail-demo-thread-tasman",
        },
      ];

      const recipientIdByKey = new Map<string, string>();
      let eventCount = 0;
      for (const recipient of campaign1Recipients) {
        const prospectId = prospectIdByKey.get(recipient.key);
        const draft = currentApprovedDraftByKey.get(recipient.key);
        if (!prospectId || !draft) throw new Error(`Missing prospect or approved draft for recipient ${recipient.key}`);
        const created = await tx.campaignRecipient.create({
          data: {
            organizationId: org.id,
            campaignId: campaign1.id,
            prospectId,
            emailDraftId: draft.id,
            email: PROSPECTS.find((item) => item.key === recipient.key)!.email as string,
            subject: draft.subject,
            body: draft.body,
            status: recipient.status,
            scheduledAt: recipient.sentAt,
            lastAttemptAt: recipient.sentAt,
            sentAt: recipient.sentAt,
            deliveredAt: recipient.deliveredAt ?? null,
            bouncedAt: recipient.bouncedAt ?? null,
            repliedAt: recipient.repliedAt ?? null,
            failureReason: recipient.failureReason ?? null,
            retryCount: 0,
            maxRetries: 3,
            idempotencyKey: `seed:${campaign1.id}:${prospectId}`,
            providerMessageId: recipient.providerMessageId,
            providerThreadId: recipient.providerThreadId ?? null,
            replySentiment: recipient.replySentiment ?? "UNKNOWN",
            replyExcerpt: recipient.replyExcerpt ?? null,
            createdAt: daysAgo(13, 10, 5),
            updatedAt: recipient.repliedAt ?? recipient.bouncedAt ?? recipient.deliveredAt ?? recipient.sentAt,
          },
          select: { id: true },
        });
        recipientIdByKey.set(recipient.key, created.id);

        await tx.emailEvent.create({
          data: {
            organizationId: org.id,
            prospectId,
            campaignId: campaign1.id,
            campaignRecipientId: created.id,
            emailAccountId: gmailAccount.id,
            type: "SENT",
            provider: "GMAIL",
            eventKey: `seed:event:${recipient.key}:sent`,
            providerEventId: recipient.providerMessageId,
            occurredAt: recipient.sentAt,
            metadata: { source: "seed", providerMessageId: recipient.providerMessageId },
            createdAt: recipient.sentAt,
          },
        });
        eventCount += 1;

        if (recipient.deliveredAt) {
          await tx.emailEvent.create({
            data: {
              organizationId: org.id,
              prospectId,
              campaignId: campaign1.id,
              campaignRecipientId: created.id,
              emailAccountId: gmailAccount.id,
              type: "DELIVERED",
              provider: "GMAIL",
              eventKey: `seed:event:${recipient.key}:delivered`,
              providerEventId: recipient.providerMessageId,
              occurredAt: recipient.deliveredAt,
              metadata: { source: "seed" },
              createdAt: recipient.deliveredAt,
            },
          });
          eventCount += 1;
        }
        if (recipient.bouncedAt) {
          await tx.emailEvent.create({
            data: {
              organizationId: org.id,
              prospectId,
              campaignId: campaign1.id,
              campaignRecipientId: created.id,
              emailAccountId: gmailAccount.id,
              type: "BOUNCED",
              provider: "GMAIL",
              eventKey: `seed:event:${recipient.key}:bounced`,
              providerEventId: recipient.providerMessageId,
              occurredAt: recipient.bouncedAt,
              metadata: { source: "seed", reason: recipient.failureReason },
              createdAt: recipient.bouncedAt,
            },
          });
          eventCount += 1;
        }
        if (recipient.repliedAt) {
          await tx.emailEvent.create({
            data: {
              organizationId: org.id,
              prospectId,
              campaignId: campaign1.id,
              campaignRecipientId: created.id,
              emailAccountId: gmailAccount.id,
              type: "REPLIED",
              provider: "GMAIL",
              eventKey: `seed:event:${recipient.key}:replied`,
              providerEventId: recipient.providerMessageId,
              occurredAt: recipient.repliedAt,
              metadata: {
                source: "seed",
                sentiment: recipient.replySentiment ?? "UNKNOWN",
                excerpt: recipient.replyExcerpt ?? null,
              },
              createdAt: recipient.repliedAt,
            },
          });
          eventCount += 1;
        }
      }

      // Unsubscribe + suppression records
      const coastalUnsubscribedAt = daysAgo(7, 16, 20);
      await tx.unsubscribeRecord.create({
        data: {
          organizationId: org.id,
          prospectId: prospectIdByKey.get("coastal")!,
          campaignRecipientId: recipientIdByKey.get("coastal")!,
          email: "sophie@coastaldentalgroup.com.au",
          emailNormalized: "sophie@coastaldentalgroup.com.au",
          source: "LINK",
          reason: "Unsubscribe link clicked in campaign email",
          ipAddress: "203.0.113.24",
          userAgent: "Mozilla/5.0 (Demo seed)",
          unsubscribedAt: coastalUnsubscribedAt,
        },
      });
      await tx.emailEvent.create({
        data: {
          organizationId: org.id,
          prospectId: prospectIdByKey.get("coastal")!,
          campaignId: campaign1.id,
          campaignRecipientId: recipientIdByKey.get("coastal")!,
          emailAccountId: gmailAccount.id,
          type: "UNSUBSCRIBED",
          provider: "GMAIL",
          eventKey: "seed:event:coastal:unsubscribed",
          occurredAt: coastalUnsubscribedAt,
          metadata: { source: "seed", unsubscribeSource: "LINK" },
          createdAt: coastalUnsubscribedAt,
        },
      });
      eventCount += 1;

      await tx.suppressionList.createMany({
        data: [
          {
            organizationId: org.id,
            email: "sophie@coastaldentalgroup.com.au",
            emailNormalized: "sophie@coastaldentalgroup.com.au",
            reason: "UNSUBSCRIBED",
            notes: "Unsubscribed via the link in the Q4 campaign email. Permanent.",
            createdByUserId: null,
            createdAt: coastalUnsubscribedAt,
          },
          {
            organizationId: org.id,
            email: "daniel@southbankfab.com.au",
            emailNormalized: "daniel@southbankfab.com.au",
            reason: "HARD_BOUNCE",
            notes: "Hard bounce (550 5.1.1) on the Q4 campaign email. Address suppressed automatically.",
            createdByUserId: null,
            createdAt: daysAgo(9, 10, 5),
          },
          {
            organizationId: org.id,
            email: "procurement@oceanicgroup.example",
            emailNormalized: "procurement@oceanicgroup.example",
            reason: "MANUAL",
            notes: "Asked not to be contacted after a referral introduction.",
            createdByUserId: admin.id,
            createdAt: daysAgo(8, 13, 30),
          },
        ],
      });

      // Draft campaign waiting for a connected sender
      const campaign2 = await tx.campaign.create({
        data: {
          organizationId: org.id,
          name: "Facility & Civil Services Pilot",
          description:
            "Draft campaign for three approved prospects. Start it once a real Gmail or Resend sender is connected in Email Accounts.",
          status: "DRAFT",
          emailAccountId: gmailAccount.id,
          createdByUserId: admin.id,
          startAt: null,
          nextSendAt: null,
          dailyLimit: 30,
          hourlyLimit: 10,
          minIntervalSeconds: 90,
          createdAt: daysAgo(2, 10, 0),
          updatedAt: daysAgo(2, 10, 0),
        },
      });

      for (const key of ["vertex", "meridian", "ironbark"]) {
        const prospectId = prospectIdByKey.get(key)!;
        const draft = currentApprovedDraftByKey.get(key)!;
        const prospect = PROSPECTS.find((item) => item.key === key)!;
        await tx.campaignRecipient.create({
          data: {
            organizationId: org.id,
            campaignId: campaign2.id,
            prospectId,
            emailDraftId: draft.id,
            email: prospect.email as string,
            subject: draft.subject,
            body: draft.body,
            status: "PENDING",
            scheduledAt: new Date(now.getTime() + HOUR),
            idempotencyKey: `seed:${campaign2.id}:${prospectId}`,
            createdAt: daysAgo(2, 10, 5),
            updatedAt: daysAgo(2, 10, 5),
          },
        });
      }

      // Background job history (no pending work: the queue is empty)
      await tx.backgroundJob.createMany({
        data: [
          {
            organizationId: org.id,
            type: "RESEARCH_PROSPECT",
            payload: { prospectId: prospectIdByKey.get("vertex")! },
            status: "COMPLETED",
            attempts: 1,
            maxAttempts: 3,
            runAt: daysAgo(3, 11, 8),
            lockedAt: daysAgo(3, 11, 9),
            lockedBy: "seed-worker",
            result: { researchId: researchIdByKey.get("vertex"), status: "COMPLETED", confidence: 84 },
            completedAt: daysAgo(3, 11, 10),
            createdByUserId: admin.id,
            createdAt: daysAgo(3, 11, 8),
            updatedAt: daysAgo(3, 11, 10),
          },
          {
            organizationId: org.id,
            type: "GENERATE_DRAFT",
            payload: { prospectId: prospectIdByKey.get("vertex")!, style: "PROFESSIONAL_DIRECT" },
            status: "COMPLETED",
            attempts: 1,
            maxAttempts: 3,
            runAt: daysAgo(3, 11, 40),
            lockedAt: daysAgo(3, 11, 41),
            lockedBy: "seed-worker",
            result: { draftId: currentApprovedDraftByKey.get("vertex")!.id, status: "DRAFT", confidence: 87 },
            completedAt: daysAgo(3, 11, 42),
            createdByUserId: admin.id,
            createdAt: daysAgo(3, 11, 40),
            updatedAt: daysAgo(3, 11, 42),
          },
          {
            organizationId: org.id,
            type: "RESEARCH_PROSPECT",
            payload: { prospectId: prospectIdByKey.get("kirribilli")! },
            status: "COMPLETED",
            attempts: 1,
            maxAttempts: 3,
            runAt: daysAgo(2, 16, 18),
            lockedAt: daysAgo(2, 16, 19),
            lockedBy: "seed-worker",
            result: { researchId: researchIdByKey.get("kirribilli"), status: "NEEDS_REVIEW", confidence: 18 },
            completedAt: daysAgo(2, 16, 20),
            createdByUserId: member.id,
            createdAt: daysAgo(2, 16, 18),
            updatedAt: daysAgo(2, 16, 20),
          },
        ],
      });

      // Audit trail / activity log
      await tx.activityLog.createMany({
        data: [
          {
            organizationId: org.id,
            userId: admin.id,
            action: "import.committed",
            entityType: "ImportBatch",
            entityId: importBatch.id,
            description: "Imported 13 prospects from bracketzlab_outbound_prospects_q4.xlsx (2 duplicates, 1 invalid row).",
            metadata: { filename: importBatch.filename, importedRows: 13, duplicateRows: 2, invalidRows: 1 },
            createdAt: daysAgo(16, 14, 2),
          },
          {
            organizationId: org.id,
            userId: admin.id,
            prospectId: prospectIdByKey.get("jatt")!,
            action: "research.completed",
            entityType: "ProspectResearch",
            entityId: researchIdByKey.get("jatt")!,
            description: "Research completed for JATT Logistics (confidence 82%).",
            metadata: { provider: "mock", model: "mock-extractive-v1", confidence: 82, evidenceCount: 1 },
            createdAt: daysAgo(11, 8, 32),
          },
          {
            organizationId: org.id,
            userId: member.id,
            prospectId: prospectIdByKey.get("jatt")!,
            action: "draft.rejected",
            entityType: "EmailDraft",
            description: "Rejected draft v1 for JATT Logistics: superseded by a more specific version.",
            metadata: { version: 1, reason: "More specific depot detail requested" },
            createdAt: daysAgo(11, 9, 40),
          },
          {
            organizationId: org.id,
            userId: admin.id,
            prospectId: prospectIdByKey.get("jatt")!,
            action: "draft.approved",
            entityType: "EmailDraft",
            description: "Approved draft v2 for JATT Logistics: Dispatch visibility across JATT Logistics' depots.",
            metadata: { version: 2, confidence: 86 },
            createdAt: daysAgo(11, 10, 20),
          },
          {
            organizationId: org.id,
            userId: member.id,
            prospectId: prospectIdByKey.get("kirribilli")!,
            action: "research.needs_review",
            entityType: "ProspectResearch",
            entityId: researchIdByKey.get("kirribilli")!,
            description: "Research for Kirribilli Property Services flagged for manual review (confidence 18%).",
            metadata: { provider: "mock", model: "mock-extractive-v1", confidence: 18, evidenceCount: 0 },
            createdAt: daysAgo(2, 16, 22),
          },
          {
            organizationId: org.id,
            userId: admin.id,
            campaignId: campaign1.id,
            action: "campaign.created",
            entityType: "Campaign",
            entityId: campaign1.id,
            description: "Created campaign Q4 Logistics & Trades Outbound with 6 recipients.",
            metadata: { recipients: 6 },
            createdAt: daysAgo(13, 10, 5),
          },
          {
            organizationId: org.id,
            userId: admin.id,
            campaignId: campaign1.id,
            action: "campaign.completed",
            entityType: "Campaign",
            entityId: campaign1.id,
            description: "Campaign Q4 Logistics & Trades Outbound completed after all recipients were processed.",
            metadata: { sent: 6, replied: 2, bounced: 1, unsubscribed: 1 },
            createdAt: daysAgo(5, 9, 25),
          },
          {
            organizationId: org.id,
            prospectId: prospectIdByKey.get("coastal")!,
            campaignId: campaign1.id,
            action: "unsubscribe.recorded",
            entityType: "UnsubscribeRecord",
            description: "Sophie Nguyen (Coastal Dental Group) unsubscribed via the email link.",
            metadata: { email: "sophie@coastaldentalgroup.com.au", source: "LINK" },
            createdAt: coastalUnsubscribedAt,
          },
          {
            organizationId: org.id,
            action: "account.needs_reattention",
            entityType: "EmailAccount",
            entityId: gmailAccount.id,
            description: "Demo Gmail mailbox marked as needing reconnection after its OAuth authorisation expired.",
            metadata: { provider: "GMAIL", email: adminEmail },
            createdAt: daysAgo(5, 17, 30),
          },
          {
            organizationId: org.id,
            userId: admin.id,
            prospectId: prospectIdByKey.get("oldharbour")!,
            action: "prospect.archived",
            entityType: "Prospect",
            description: "Archived Old Harbour Demolition: not a fit for this quarter.",
            metadata: { reason: "Not a fit this quarter" },
            createdAt: daysAgo(1, 9, 45),
          },
        ],
      });

      return {
        organization: org.name,
        users: 2,
        prospects: prospectIdByKey.size,
        research: researchIdByKey.size,
        drafts: DRAFTS.length,
        campaigns: 2,
        recipients: campaign1Recipients.length + 3,
        events: eventCount,
        suppressions: 3,
        unsubscribes: 1,
        emailAccountStatus: "NEEDS_REATTENTION (demo Gmail — connect a real account to send)",
        admin: adminEmail,
        member: memberEmail,
      };
    },
    { timeout: 300_000, maxWait: 30_000 },
  );

  console.log("PartnerPulse seed complete.");
  console.log(JSON.stringify(summary, null, 2));
  console.log(`\nSign in with either account (password for both: ${adminPassword === memberPassword ? adminPassword : "see SEED_ADMIN_PASSWORD / SEED_MEMBER_PASSWORD"}):`);
  console.log(`  Admin:  ${adminEmail}`);
  console.log(`  Member: ${memberEmail}`);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
