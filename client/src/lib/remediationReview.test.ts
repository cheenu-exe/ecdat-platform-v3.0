import { describe, expect, it } from "vitest";
import { labCheckKind, labCheckOptions, recordedCommit, remediationLabUrl, rescanFindingStatus, scanKeyFromRemediationPath } from "./remediationReview";

describe("real remediation review", () => {
  it("keeps saved assessment identity intact and URL-encodes finding identifiers", () => {
    const url = remediationLabUrl("scan_AbC-123", "repo-key/with space");
    expect(url).toBe("/remediation-lab/scan_AbC-123/repo-key%2Fwith%20space");
    expect(scanKeyFromRemediationPath(url)).toBe("scan_AbC-123");
    expect(scanKeyFromRemediationPath("/remediation-queue/scan_AbC-123")).toBe("scan_AbC-123");
    expect(scanKeyFromRemediationPath("/remediation-queue")).toBeUndefined();
  });
  it("only offers tests for supported algorithms and parameter sets", () => {
    expect(labCheckKind("X25519 + ML-KEM-768")).toBe("ML-KEM-768");
    expect(labCheckKind("ECDSA + ML-DSA-65")).toBe("ML-DSA-65");
    expect(labCheckKind("ML-KEM-1024")).toBe("ML-KEM-1024");
    expect(labCheckKind("ML-DSA-87")).toBe("ML-DSA-87");
    expect(labCheckKind("ML-KEM-999")).toBeNull();
    expect(labCheckKind("ML-KEM-768 + ML-DSA-65")).toBeNull();
    expect(labCheckKind("AES-256")).toBeNull();
    expect(labCheckOptions("ML-KEM-768 for key establishment; ML-DSA-65 for signatures")).toEqual(["ML-KEM-768", "ML-DSA-65"]);
    expect(labCheckOptions("SHA-256 or SHA-3-256")).toEqual(["SHA-256"]);
    expect(labCheckOptions("AES-256-GCM with ML-KEM-768 key wrapping")).toEqual(["AES-256-GCM", "ML-KEM-768"]);
    expect(labCheckKind()).toBeNull();
  });
  it("trusts only stored commit SHAs for comparison", () => {
    expect(recordedCommit([{ assumptionKey: "repository-commit", value: "a".repeat(40) }])).toBe("a".repeat(40));
    expect(recordedCommit([{ assumptionKey: "repository-commit", value: "Not resolved" }])).toBeNull();
  });
  it("keeps an absent finding distinct from a verified remediation", () => {
    expect(rescanFindingStatus("one", [{ findingKey: "one" }], true)).toBe("detected");
    expect(rescanFindingStatus("one", [], true)).toBe("not-observed-incomplete");
    expect(rescanFindingStatus("one", [], false)).toBe("not-observed-bounded");
  });
});
