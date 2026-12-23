import type { DraftResult, ResearchResult } from "@/lib/ai/schemas";
import type { FetchedWebsite } from "@/lib/ai/website";

export interface MockProspectInput {
  companyName: string;
  contactName: string | null;
  decisionMakerRole: string | null;
  email?: string | null;
  website: string | null;
  country: string | null;
  industry: string | null;
  companySize: string | null;
  businessEvidence: string | null;
  opportunity: string | null;
  researchSource: string | null;
}

export interface MockResearchInput {
  prospect: MockProspectInput;
  website: FetchedWebsite | null;
  websiteError: string | null;
}

function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length >= 18);
}

function websiteHasEvidence(website: FetchedWebsite | null, evidence: ResearchResult["evidence"]): boolean {
  return Boolean(website && evidence.some((item) => Boolean(item.sourceUrl)));
}

function firstSentences(text: string | null, count: number, maxChars = 420): string[] {
  if (!text) return [];
  return splitSentences(text)
    .slice(0, count)
    .map((sentence) => (sentence.length > maxChars ? `${sentence.slice(0, maxChars - 1).trimEnd()}…` : sentence));
}

function uniqueStrings(values: string[]): string[] {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

function splitOpportunities(value: string | null): string[] {
  if (!value) return [];
  return uniqueStrings(
    value
      .split(/[\n;•]+|(?:,\s*)|(?:\s+and\s+(?=[a-z]))/i)
      .map((part) => part.replace(/^[-–—\d.)\s]+/, "").trim())
      .filter((part) => part.length >= 4),
  ).slice(0, 4);
}

function lowerFirst(value: string): string {
  if (!value) return value;
  // Preserve acronyms and proper nouns.
  if (/^[A-Z]{2,}/.test(value)) return value;
  return value.charAt(0).toLowerCase() + value.slice(1);
}

function trimSentence(value: string): string {
  return value.replace(/[.\s]+$/, "");
}

/**
 * Deterministic, extractive research used ONLY when AI_PROVIDER=mock.
 * It never invents facts: evidence comes from the fetched page or explicitly
 * labelled imported notes. Records without independently fetched evidence are
 * always sent to manual review.
 */
export function buildMockResearch(input: MockResearchInput): ResearchResult {
  const p = input.prospect;
  const evidence: ResearchResult["evidence"] = [];
  const missingInformation: string[] = [];
  const documentedActivities: string[] = [];

  if (input.website) {
    const sentences = firstSentences(
      [input.website.description, input.website.text].filter(Boolean).join(" "),
      3,
    );
    for (const claim of sentences.slice(0, 2)) {
      if (evidence.some((item) => item.claim === claim)) continue;
      evidence.push({
        claim,
        sourceUrl: input.website.finalUrl,
        sourceTitle: input.website.title || new URL(input.website.finalUrl).hostname,
      });
    }
    documentedActivities.push(...sentences.slice(0, 4));
  } else if (input.websiteError) {
    missingInformation.push(`Company website could not be analysed: ${input.websiteError}`);
  } else {
    missingInformation.push("No company website was provided.");
  }

  if (p.businessEvidence) {
    const notes = firstSentences(p.businessEvidence, 2);
    const claims = notes.length ? notes : [p.businessEvidence.slice(0, 420)];
    if (!input.website) {
      for (const claim of claims) {
        evidence.push({ claim, sourceUrl: null, sourceTitle: "Imported prospect data (unverified)" });
      }
      documentedActivities.push(...claims);
    }
  }

  const opportunityAreas = splitOpportunities(p.opportunity);
  if (!opportunityAreas.length) {
    missingInformation.push("No specific technology opportunity was documented; validate priorities during discovery.");
  }
  if (!p.contactName) missingInformation.push("Contact name is unknown; greeting should address the company team.");
  if (!p.decisionMakerRole) missingInformation.push("Decision-maker role was not provided.");
  if (!p.country) missingInformation.push("Country was not provided.");
  if (!p.industry) missingInformation.push("Industry was not provided.");
  if (!evidence.length) missingInformation.push("No public evidence was collected to support personalisation.");

  const hasVerifiedEvidence = websiteHasEvidence(input.website, evidence);
  const technologyOpportunities: ResearchResult["technologyOpportunities"] = opportunityAreas.map((area) => ({
    area,
    rationale: `Imported prospecting notes suggest exploring ${lowerFirst(area)}. This is a hypothesis to validate in conversation, not a confirmed gap.`,
    evidence: hasVerifiedEvidence
      ? `Potential fit inferred from imported notes, alongside publicly documented activity: ${trimSentence(evidence[0].claim)}.`
      : "Listed in imported prospecting notes only — not independently verified.",
  }));

  const companySummary = hasVerifiedEvidence
    ? [
        input.website?.description || evidence[0]?.claim,
        p.industry ? `Operates in ${p.industry}${p.country ? ` with a presence in ${p.country}` : ""}.` : null,
      ]
        .filter(Boolean)
        .join(" ")
        .slice(0, 1000)
    : `Imported prospect${p.industry ? ` in ${p.industry}` : ""}${p.country ? ` (${p.country})` : ""}. Limited independently verified public evidence is available.`;

  // Verified website text is enough to complete research. Opportunity notes are
  // optional hypotheses for outreach, not a prerequisite for verified evidence.
  const missingForReview = !hasVerifiedEvidence;
  const confidence = hasVerifiedEvidence ? (opportunityAreas.length ? 64 : 60) : evidence.length ? 38 : 12;
  const notesLabel = p.businessEvidence || p.opportunity || p.researchSource ? " and imported prospecting notes" : "";

  return {
    companySummary,
    industry: p.industry,
    businessModel: null,
    offerings: [],
    documentedActivities: uniqueStrings(documentedActivities).slice(0, 6),
    decisionMakerContext: p.decisionMakerRole
      ? `Imported target role: ${p.decisionMakerRole}. The person's actual responsibilities and priorities are not yet verified.`
      : null,
    operationalSignals: [],
    technologyOpportunities,
    bracketsLabFit: opportunityAreas.length
      ? `BracketzLab could explore ${opportunityAreas.join(", ").toLowerCase()} with ${p.companyName} as an external technology partner, if discovery confirms these priorities.`
      : `BracketzLab could explore operational software opportunities with ${p.companyName} once more evidence is gathered.`,
    evidence,
    missingInformation: uniqueStrings(missingInformation),
    confidence,
    needsManualReview: missingForReview,
    reasoning: hasVerifiedEvidence
      ? `Local mock provider (demo mode): extractive summary built from fetched website text${notesLabel}. No generative AI was used.`
      : "Local mock provider (demo mode): independent public evidence is insufficient, so this record is flagged for manual review rather than generating personalised outreach.",
  };
}

export interface MockDraftInput {
  prospect: MockProspectInput & { id?: string };
  research: {
    companySummary: string | null;
    industry: string | null;
    technologyOpportunities: ResearchResult["technologyOpportunities"];
    evidence: ResearchResult["evidence"];
    missingInformation: string[];
  };
  style: "PROFESSIONAL_DIRECT" | "CONSULTATIVE" | "SHORT_CONVERSATIONAL";
  sender: { name: string; title: string; company: string; calendarLink?: string | null };
}

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/**
 * Deterministic, evidence-bound email writer for AI_PROVIDER=mock (local demos/tests).
 * Output still varies by company, evidence, opportunity and selected style.
 */
export function buildMockDraft(input: MockDraftInput): DraftResult {
  const { prospect: p, research, style, sender } = input;
  const seed = hashString(`${p.id ?? ""}:${p.companyName}:${style}`);
  const evidence = research.evidence[0];
  const secondEvidence = research.evidence[1];
  const opportunities = research.technologyOpportunities.length
    ? research.technologyOpportunities
    : [];
  const primary = opportunities[0];
  const areaList = opportunities.slice(0, 2).map((item) => lowerFirst(trimSentence(item.area)));
  const greeting = p.contactName ? `Hi ${p.contactName.split(/\s+/)[0]},` : `Hello ${p.companyName} Team,`;
  const signature = `Best regards,\n${sender.name}\n${sender.title}\n${sender.company}`;
  const evidenceLine = evidence
    ? `${p.companyName}${research.industry ? ` in ${research.industry.toLowerCase()}` : ""}${p.country ? `, ${p.country},` : ""} caught my attention while reviewing companies in the space, particularly the fact that ${lowerFirst(trimSentence(evidence.claim))}.`
    : `I came across ${p.companyName} while reviewing companies${research.industry ? ` in ${research.industry.toLowerCase()}` : ""}${p.country ? ` in ${p.country}` : ""}.`;
  const evidenceLine2 = secondEvidence
    ? ` The public information also notes that ${lowerFirst(trimSentence(secondEvidence.claim))}.`
    : "";

  const areaText = areaList.length
    ? areaList.join(" and ")
    : "operational visibility and workflow automation";

  let subject: string;
  let body: string;

  if (style === "SHORT_CONVERSATIONAL") {
    const subjects = [
      `${p.companyName} + ${trimSentence(primary?.area ?? "operational visibility")}`,
      `Quick question about ${p.companyName}`,
      `Technology at ${p.companyName}`,
    ];
    subject = subjects[seed % subjects.length];
    body = `${greeting}

${evidenceLine}${evidenceLine2}

It made me wonder whether there is value in exploring ${areaText} at ${p.companyName} — not assuming there's a gap, just an area that could be worth a look.

I'm ${sender.name}, ${sender.title} at ${sender.company}. We act as an external technology partner to companies like yours, designing and building custom software, dashboards, workflow automation and practical AI systems.

Would you be open to a short 15-minute conversation to see whether this is relevant?

${signature}`;
  } else if (style === "CONSULTATIVE") {
    const subjects = [
      `Exploring ${trimSentence(primary?.area ?? "technology opportunities")} with ${p.companyName}`,
      `${p.companyName}: a conversation on ${trimSentence(primary?.area ?? "operational technology")}`,
      `A partnership thought for ${p.companyName}`,
    ];
    subject = subjects[seed % subjects.length];
    body = `${greeting}

${evidenceLine}${evidenceLine2}

As companies${research.industry ? ` in ${research.industry.toLowerCase()}` : ""} look to get more from their operations, areas such as ${areaText} can be worth exploring together. I don't want to assume this is a current priority for ${p.companyName} — it simply looks like a practical place where the right technology could make a difference over time.

I'm ${sender.name}, ${sender.title} at ${sender.company}. We work alongside internal teams as a long-term external technology partner, helping to shape, build and improve custom software, operational dashboards, workflow automation and AI-enabled systems.

If it would be useful, I'd welcome an introductory conversation to understand how ${p.companyName} operates today and whether there's a fit worth exploring further.

${signature}`;
  } else {
    const subjects = [
      `${p.companyName} — exploring ${trimSentence(primary?.area ?? "technology opportunities")}`,
      `Technology opportunities at ${p.companyName}`,
      `A note for ${p.companyName} on ${trimSentence(primary?.area ?? "operational systems")}`,
    ];
    subject = subjects[seed % subjects.length];
    body = `${greeting}

${evidenceLine}${evidenceLine2}

That makes ${areaText} an area worth exploring. As operations grow, clearer visibility and well-designed workflow automation can become increasingly useful — though I don't want to assume this is a challenge for ${p.companyName} today.

I'm ${sender.name}, ${sender.title} at ${sender.company}. We work with businesses as an external technology partner, helping them build custom software, operational dashboards, workflow automation and AI-powered systems.

I thought there could be an opportunity to explore whether our engineering team could support ${p.companyName} with technology initiatives in this area.

Would you be open to a brief conversation to explore whether this is relevant?

${signature}`;
  }

  const warnings: string[] = [];
  if (!p.contactName) warnings.push("No verified contact name — the email greets the company team.");
  if (!p.email) warnings.push("No recipient email is on file; add one before approval.");
  if (!secondEvidence) warnings.push("Personalisation relies on a single piece of evidence — review the opening carefully.");
  if (!p.decisionMakerRole) warnings.push("No decision-maker role was provided; relevance to the recipient is unverified.");
  warnings.push("Generated with the local mock provider (demo mode), not OpenAI.");

  return {
    subject: subject.slice(0, 180),
    body,
    reasoning: `Mock provider: selected the ${style.toLowerCase().replace(/_/g, " ")} style and anchored the opening on the first verified evidence claim. The opportunity is framed as a question to explore around ${areaText}, without asserting an existing problem. Sender identity was inserted from the signed-in user's profile.`,
    confidenceScore: secondEvidence ? 74 : 66,
    evidenceUsed: evidence ? [{ claim: evidence.claim, sourceUrl: evidence.sourceUrl ?? null }] : [],
    missingInformationWarnings: warnings,
  };
}
