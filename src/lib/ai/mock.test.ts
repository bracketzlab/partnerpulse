import { describe, expect, it } from "vitest";
import { buildMockDraft, buildMockResearch, type MockProspectInput } from "@/lib/ai/mock";
import type { FetchedWebsite } from "@/lib/ai/website";

const website: FetchedWebsite = {
  url: "https://acme.example",
  finalUrl: "https://acme.example/",
  title: "Acme Industrial",
  description: "Acme Industrial supplies warehouse equipment across the UK.",
  text: "Acme Industrial supplies warehouse equipment across the UK. The company operates three regional depots and supports customers with maintenance contracts.",
};

function prospect(overrides: Partial<MockProspectInput> = {}): MockProspectInput {
  return {
    companyName: "Acme Industrial",
    contactName: "Jane Doe",
    decisionMakerRole: "Operations Director",
    email: "jane@acme.example",
    website: website.url,
    country: "United Kingdom",
    industry: "Industrial supplies",
    companySize: "50-100",
    businessEvidence: null,
    opportunity: null,
    researchSource: null,
    ...overrides,
  };
}

describe("buildMockResearch", () => {
  it("completes research from a fetched website even without imported opportunity notes", () => {
    const result = buildMockResearch({ prospect: prospect(), website, websiteError: null });

    expect(result.evidence.length).toBeGreaterThan(0);
    expect(result.evidence[0].sourceUrl).toBe(website.finalUrl);
    expect(result.needsManualReview).toBe(false);
    expect(result.confidence).toBeGreaterThanOrEqual(55);
    expect(result.technologyOpportunities).toEqual([]);
    expect(result.reasoning).toContain("fetched website text");
    expect(result.reasoning).not.toContain("imported prospecting notes");
  });

  it("keeps imported opportunity hypotheses when supplied", () => {
    const result = buildMockResearch({
      prospect: prospect({ opportunity: "workflow automation, customer portal" }),
      website,
      websiteError: null,
    });

    expect(result.needsManualReview).toBe(false);
    expect(result.technologyOpportunities.map((item) => item.area)).toEqual([
      "workflow automation",
      "customer portal",
    ]);
    expect(result.technologyOpportunities[0].evidence).toContain("publicly documented activity");
  });

  it("flags records with only unverified imported notes for manual review", () => {
    const result = buildMockResearch({
      prospect: prospect({
        website: null,
        businessEvidence: "Imported notes say the company uses manual spreadsheets for scheduling.",
        opportunity: "workflow automation",
      }),
      website: null,
      websiteError: "Website could not be fetched.",
    });

    expect(result.needsManualReview).toBe(true);
    expect(result.confidence).toBeLessThan(55);
    expect(result.evidence.every((item) => item.sourceUrl === null)).toBe(true);
  });

  it("flags records when the website yields no usable sentences", () => {
    const emptyWebsite: FetchedWebsite = {
      url: "https://acme.example",
      finalUrl: "https://acme.example/",
      title: "Acme",
      description: "",
      text: "",
    };
    const result = buildMockResearch({
      prospect: prospect({ businessEvidence: null, opportunity: null }),
      website: emptyWebsite,
      websiteError: null,
    });

    expect(result.needsManualReview).toBe(true);
    expect(result.evidence).toEqual([]);
  });

  it("keeps short but meaningful website sentences as evidence", () => {
    const shortWebsite: FetchedWebsite = {
      url: "https://acme.example",
      finalUrl: "https://acme.example/",
      title: "Acme",
      description: "We build custom homes.",
      text: "",
    };
    const result = buildMockResearch({
      prospect: prospect(),
      website: shortWebsite,
      websiteError: null,
    });

    expect(result.needsManualReview).toBe(false);
    expect(result.evidence[0].claim).toBe("We build custom homes.");
  });
});

describe("buildMockDraft", () => {
  it("writes a draft from website-only research without opportunities", () => {
    const research = buildMockResearch({ prospect: prospect(), website, websiteError: null });
    const draft = buildMockDraft({
      prospect: { ...prospect(), id: "prospect-1" },
      research: {
        companySummary: research.companySummary,
        industry: research.industry,
        technologyOpportunities: research.technologyOpportunities,
        evidence: research.evidence,
        missingInformation: research.missingInformation,
      },
      style: "PROFESSIONAL_DIRECT",
      sender: { name: "Aman Sultan Baig", title: "Founder & CEO", company: "BracketzLab" },
    });

    expect(draft.evidenceUsed).toHaveLength(1);
    expect(draft.evidenceUsed[0].sourceUrl).toBe(website.finalUrl);
    expect(draft.body).toContain("Acme Industrial");
    expect(draft.missingInformationWarnings.join(" ")).not.toContain("No research evidence");
  });
});
