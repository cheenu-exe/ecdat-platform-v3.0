type LabLaunchableFinding = {
  findingKey: string;
  algorithm: string;
  library?: string | null;
  cryptoRole: string;
  riskLevel: string;
  quantumVulnerable: boolean;
  hndlExposure: boolean;
  sourceLocation: string;
  dataLifetimeYears: number;
  migrationMonths: number;
  confidence: number;
};

export function openFindingInLab(finding: LabLaunchableFinding, scanKey?: string) {
  if (!scanKey) return;
  window.location.assign(`/remediation-lab/${encodeURIComponent(scanKey)}/${encodeURIComponent(finding.findingKey)}`);
}

export function remediationQueueUrl(scanKey?: string | null) {
  return scanKey ? `/remediation-queue/${encodeURIComponent(scanKey)}` : "/remediation-queue";
}
