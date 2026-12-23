import { describe, expect, it } from "vitest";
import { buildFindingMigrationStrategies } from "./migrationPlanner";
import { recommendationsFor } from "./ecdatSeed";
import { analyzeRepositoryFiles, parsePublicGitHubRepository } from "./scanners/repositoryScanner";
import { resolveMigrationPlan } from "../shared/migrationPlan";

describe("finding-specific migration planning", () => {
  const repo = parsePublicGitHubRepository("https://github.com/example/crypto-service");
  const findings = analyzeRepositoryFiles(repo, "main", [
    {path:"VulnerableCrypto.java",content:`class VulnerableCrypto {
      void example() throws Exception {
        KeyPairGenerator.getInstance("RSA");
        Signature.getInstance("SHA256withRSA");
        Signature.getInstance("SHA256withECDSA");
        Cipher.getInstance("AES/GCM/NoPadding");
        MessageDigest.getInstance("MD5");
      } }`},
    {path:"requirements.txt",content:"PyJWT==2.8.0"},
  ]);
  const recommendations = recommendationsFor(findings);
  const strategies = buildFindingMigrationStrategies(findings, recommendations);
  it("covers every real scanner finding and selects the correct operation", () => {
    expect(strategies).toHaveLength(findings.length);
    expect(strategies.length).toBeGreaterThanOrEqual(4);
    const rsa = strategies.find(s=>s.algorithm==="RSA");
    expect(rsa).toMatchObject({kind:"review",target:expect.stringContaining("confirm actual use")});
    expect(rsa?.steps[1]?.title).toBe("Resolve migration prerequisites");
    expect(strategies.find(s=>s.algorithm==="ECDSA")).toMatchObject({kind:"migration",target:expect.stringContaining("ML-DSA")});
    expect(strategies.find(s=>s.algorithm==="AES-GCM")).toMatchObject({kind:"monitor",target:expect.stringContaining("Retain")});
    expect(strategies.find(s=>s.algorithm.includes("JWT"))).toMatchObject({kind:"review",target:expect.stringContaining("Confirm configuration")});
    for (const strategy of strategies) {
      expect(strategy.steps.length).toBeGreaterThanOrEqual(3);
      expect(strategy.validationGates.length).toBeGreaterThanOrEqual(2);
    }
  });
  it("generates actionable drafts automatically, preserves user statuses, and leaves monitoring out of execution", () => {
    const keys = recommendations.map(r=>r.findingKey);
    const createdAt = new Date("2026-12-23T00:00:00Z");
    expect(resolveMigrationPlan(keys,[],createdAt)).toEqual(keys.map(findingKey=>({findingKey,status:"Planned",addedAt:+createdAt})));
    const statuses = [{findingKey:keys[0]!,status:"Discovered" as const,addedAt:123},{findingKey:keys[1]!,status:"In Progress" as const,addedAt:456},{findingKey:"stale",status:"Complete" as const,addedAt:789}];
    const resolved = resolveMigrationPlan(keys,statuses,createdAt);
    expect(resolved).toContainEqual(statuses[0]);
    expect(resolved).toContainEqual(statuses[1]);
    expect(resolved.some(row=>row.findingKey==="stale")).toBe(false);
    expect(resolved.some(row=>row.findingKey===strategies.find(s=>s.kind==="monitor")?.findingKey)).toBe(false);
  });
  it("does not invent plans if no findings exist", () => {
    expect(buildFindingMigrationStrategies([],[])).toEqual([]);
    expect(resolveMigrationPlan([],[],new Date())).toEqual([]);
  });
});
