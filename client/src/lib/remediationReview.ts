export type LabCheckKind = "ML-KEM-512" | "ML-KEM-768" | "ML-KEM-1024" | "ML-DSA-44" | "ML-DSA-65" | "ML-DSA-87" | "SHA-256" | "AES-256-GCM";
const supported: LabCheckKind[] = ["ML-KEM-512", "ML-KEM-768", "ML-KEM-1024", "ML-DSA-44", "ML-DSA-65", "ML-DSA-87", "SHA-256", "AES-256-GCM"];

export function labCheckOptions(candidate?: string | null): LabCheckKind[] {
  if (!candidate) return [];
  const matches = Array.from(new Set(candidate.toUpperCase().match(/\b(?:ML-(?:KEM|DSA)-\d+|SHA-256|AES-256-GCM)\b/g) ?? []));
  return matches.filter((kind): kind is LabCheckKind => supported.includes(kind as LabCheckKind));
}

export function labCheckKind(candidate?: string | null): LabCheckKind | null {
  const matches = labCheckOptions(candidate);
  return matches.length === 1 ? matches[0]! : null;
}

export function rescanFindingStatus(findingKey: string, findings: readonly { findingKey: string }[], incomplete: boolean) {
  if (findings.some(finding => finding.findingKey === findingKey)) return "detected";
  return incomplete ? "not-observed-incomplete" : "not-observed-bounded";
}

export function remediationLabUrl(scanKey: string, findingKey: string) {
  return `/remediation-lab/${encodeURIComponent(scanKey)}/${encodeURIComponent(findingKey)}`;
}

export function scanKeyFromRemediationPath(path: string) {
  const segment = path.match(/^\/remediation-(?:queue|lab)\/([^/]+)/)?.[1];
  if (!segment) return undefined;
  try { return decodeURIComponent(segment); } catch { return undefined; }
}

/** Only a recorded commit SHA can establish same-revision comparison. */
export function recordedCommit(assumptions: readonly { assumptionKey: string; value: string }[] | undefined) {
  const commit = assumptions?.find(row => row.assumptionKey === "repository-commit")?.value;
  return commit && /^[a-f0-9]{40}$/i.test(commit) ? commit : null;
}
