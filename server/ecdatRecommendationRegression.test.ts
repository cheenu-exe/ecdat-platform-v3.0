import { describe, expect, it } from "vitest";
import { recommendationsFor, refreshSavedRecommendations, getSeededScenario } from "./ecdatSeed";
import { analyzeRepositoryFiles, parsePublicGitHubRepository } from "./scanners/repositoryScanner";
import { labCheckKind } from "../client/src/lib/remediationReview";

describe("remediation role regression from recorded ECDH workflow", () => {
  const repo = parsePublicGitHubRepository("https://github.com/example/crypto-test");
  const finding = analyzeRepositoryFiles(repo, "main", [{ path: "src/node/crypto_utils.ts", content: 'const key = createECDH("prime256v1");' }])[0]!;
  it("routes actual ECDH scanner evidence to key establishment and an executable lab test", () => {
    expect(finding.cryptoRole).toBe("Key establishment");
    const [recommendation] = recommendationsFor([finding]);
    expect(recommendation?.recommendationType).toBe("Hybrid key establishment");
    expect(recommendation?.candidate).toBe("X25519 + ML-KEM-768");
    expect(labCheckKind(recommendation?.candidate)).toBe("ML-KEM-768");
  });
  it("repairs saved incorrect guidance without changing the scan or finding identity", () => {
    const [good] = recommendationsFor([finding]);
    const old = { ...good!, recommendationType: "Integrity modernisation", candidate: "SHA-256 or SHA-3-256, depending on protocol support", id: 42, status: "open", scanKey: "scan_old", priority: 14 };
    const [repaired] = refreshSavedRecommendations([finding], [old]);
    expect(repaired).toMatchObject({ id: 42, scanKey: "scan_old", findingKey: finding.findingKey, candidate: "X25519 + ML-KEM-768", status: "open", priority: 14 });
  });
  it("does not silently treat ambiguous RSA usage or transport as a digest problem", () => {
    const base = getSeededScenario("python-web").findings[0]!;
    const [rsa, tls, hash] = recommendationsFor([
      { ...base, findingKey: "rsa", algorithm: "RSA", cryptoRole: "Key establishment or signature" },
      { ...base, findingKey: "tls", cryptoRole: "Transport security", quantumVulnerable: false, classicalRisk: "High" },
      { ...base, findingKey: "hash", cryptoRole: "Integrity verification", quantumVulnerable: false, classicalRisk: "High" },
    ]);
    expect(rsa?.candidate).toContain("confirm actual use");
    expect(tls?.recommendationType).toBe("Transport configuration review");
    expect(hash?.recommendationType).toBe("Integrity modernisation");
  });
});
