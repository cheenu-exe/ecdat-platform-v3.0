import { describe, expect, it } from "vitest";
import { deterministicPatch, strategyForFinding } from "./remediationRules";

describe("deterministic remediation selection", () => {
  it("derives an ML-DSA strategy for signature findings", () => {
    const strategy = strategyForFinding({ algorithm: "RSA-2048", cryptoRole: "Digital signature", quantumVulnerable: true });
    expect(strategy.target).toContain("ML-DSA-65");
    expect(strategy.validationGates.length).toBeGreaterThan(0);
  });
  it("derives an ML-KEM strategy for key-establishment findings", () => {
    const strategy = strategyForFinding({ algorithm: "RSA-2048", cryptoRole: "Key exchange", quantumVulnerable: true });
    expect(strategy.target).toContain("ML-KEM-768");
  });
  it("applies a deterministic SHA-1 rule only for a unique supported source construct", () => {
    const strategy = strategyForFinding({ algorithm: "SHA-1", cryptoRole: "Hash", quantumVulnerable: false });
    const patch = deterministicPatch({ path: "src/hash.js", source: 'const h = crypto.createHash("sha1");', algorithm: "SHA-1", strategy });
    expect(patch?.after).toBe('createHash("sha256")');
    expect(patch?.caveats).toContain("not a post-quantum replacement");
  });
  it("declines ambiguous or unsupported PQC transformations for AI fallback", () => {
    const strategy = strategyForFinding({ algorithm: "RSA-2048", cryptoRole: "Key exchange", quantumVulnerable: true });
    expect(deterministicPatch({ path: "src/keys.ts", source: "createPrivateKey(data)", algorithm: "RSA-2048", strategy })).toBeNull();
    expect(deterministicPatch({ path: "src/hash.js", source: 'a=createHash("sha1"); b=createHash("sha1");', algorithm: "SHA-1", strategy })).toBeNull();
  });
});
