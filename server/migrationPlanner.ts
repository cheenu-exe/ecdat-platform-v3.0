import type { FindingMigrationStrategy } from "../shared/migrationPlan";
import type { SeedFinding, SeedRecommendation } from "./ecdatSeed";

/** Deterministic planning from retained evidence, not a claim that a patch or test exists. */
export function buildFindingMigrationStrategies(findings: SeedFinding[], recommendations: SeedRecommendation[]): FindingMigrationStrategy[] {
  const byKey = new Map(recommendations.map(r => [r.findingKey, r]));
  return findings.map(finding => {
    const recommendation = byKey.get(finding.findingKey);
    const base = {
      findingKey: finding.findingKey,
      assetName: finding.assetName,
      algorithm: finding.algorithm,
      sourceLocation: finding.sourceLocation,
    };
    const observe = { title: "Validate evidence", detail: "Confirm the observed " + finding.cryptoRole + " operation at " + finding.sourceLocation + "; establish runtime use, parameters and dependency versions." };
    if (!recommendation) {
      const uncertain = finding.classicalRisk !== "Low" || finding.quantumRisk !== "Low" || /not observed|not inferred/i.test(finding.algorithm) || finding.assetType === "Dependency manifest";
      return {
        ...base,
        kind: uncertain ? "review" : "monitor",
        target: uncertain ? "Confirm configuration and actual cryptographic use before choosing a target" : "Retain the observed primitive if its parameters and usage are validated",
        rationale: uncertain ? "Retained evidence is insufficient to justify a specific replacement." : "No actionable public-key or high classical-risk finding was inferred; a migration is not justified by this observation alone.",
        steps: [observe, { title: "Review parameters", detail: "Validate key sizes, modes, lifecycle and dependency support as applicable; record any additional risk evidence." }, { title: "Reassess", detail: "Rescan following dependency, configuration or cryptographic changes; generate a new migration candidate if risks are confirmed." }],
        validationGates: ["Evidence and runtime configuration reviewed", "Document the decision and remaining uncertainty"],
      };
    }
    const review = /review/i.test(recommendation.recommendationType);
    const type = recommendation.recommendationType;
    const design = type === "Hybrid key establishment" ? "Identify both protocol endpoints and supported provider versions; prototype the proposed negotiated target without changing production."
      : type === "Hybrid signature" ? "Inventory signers, verifiers, certificate or signed-format consumers; prototype the target with versioned interoperability."
      : type === "Integrity modernisation" ? "Identify digest consumers, stored values and format identifiers; design a compatible versioned transition."
      : type === "Symmetric protection and key wrapping" ? "Review bulk encryption separately from key wrapping, rotation and recovery."
      : "Resolve the observed role, configuration and compatibility requirements before selecting any concrete replacement.";
    const steps = [
      observe,
      { title: review ? "Resolve migration prerequisites" : "Design target and compatibility", detail: design + " " + recommendation.compatibility },
      { title: review ? "Approve a concrete strategy" : "Approve migration strategy", detail: "Review the candidate, dependencies, acceptance criteria and rollback before authorizing source changes. Candidate: " + recommendation.candidate },
      { title: "Prepare isolated implementation", detail: review ? "Only after the unresolved prerequisites are confirmed, propose a compatible change in an isolated copy. Do not blindly substitute primitives." : "Use a supported deterministic rule if available; otherwise review a manual or explicitly authorized AI proposal. Approve the exact patch separately." },
      { title: "Validate and compare", detail: "Run applicable builds, tests and dependency checks, then rescan the same scope. Record real results, unresolved findings and rollback evidence before deciding whether to deploy." },
    ];
    return {
      ...base,
      kind: review ? "review" : "migration",
      target: recommendation.candidate,
      rationale: recommendation.migrationNotes,
      steps,
      validationGates: [
        recommendation.compatibility,
        "Explicit strategy approval and separate exact-patch approval",
        "Actual build, functional tests and dependency validation where supported",
        "Before/after scan comparison with equivalent scope and documented rollback",
      ],
    };
  });
}
