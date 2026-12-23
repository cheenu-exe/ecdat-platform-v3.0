export type LabCheckKind = "ML-KEM-512" | "ML-KEM-768" | "ML-KEM-1024" | "ML-DSA-44" | "ML-DSA-65" | "ML-DSA-87";

export function labCheckKind(candidate?: string | null): LabCheckKind | null {
  if (!candidate) return null;
  const matches = Array.from(new Set(candidate.toUpperCase().match(/\bML-(?:KEM|DSA)-\d+\b/g) ?? []));
  const supported: LabCheckKind[] = ["ML-KEM-512", "ML-KEM-768", "ML-KEM-1024", "ML-DSA-44", "ML-DSA-65", "ML-DSA-87"];
  return matches.length === 1 && supported.includes(matches[0] as LabCheckKind) ? matches[0] as LabCheckKind : null;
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
