export const labStages = ["select", "clone", "plan", "recommend", "patch", "build", "rescan", "verify"] as const;
export type LabStage = typeof labStages[number];
export type LabCommand = { label: string; exitCode: number | null; output: string; milliseconds: number };
export type LabObservation = { findingKey: string; algorithm: string; path: string; risk: string; quantumVulnerable: boolean };
export type LabScan = { files: string[]; findings: LabObservation[]; incomplete: boolean };
export type LabPatch = { path: string; before: string; after: string; rationale: string; caveats: string };
export type LabMigrationTask = {
  id: string;
  title: string;
  detail: string;
  status: "required" | "blocked" | "complete";
  blocking: boolean;
};
export type LabRecord = {
  configurationReview?: boolean;
  verifiedBlob?: string;
  activity?: Array<{ stage: LabStage; at: string; result: "started" | "completed" | "failed"; approval?: "strategy" | "patch"; actor: number }>;
  repository: string; commit: string; targetPath: string; targetKey: string;
  stage: LabStage; baseline?: LabScan; source?: string; manifest?: string; migrationTasks?: LabMigrationTask[];
  strategy?: { target: string; rationale: string; validationGates: string[]; source: "pqc-guidance"; approved: boolean };
  patch?: LabPatch; patchSource?: "deterministic" | "manual" | "ai-fallback"; diff?: string; approved?: boolean; commands: LabCommand[];
  buildOk?: boolean; testsOk?: boolean; dependencyOk?: boolean; after?: LabScan;
  comparison?: { removed: LabObservation[]; remaining: LabObservation[]; added: LabObservation[]; targetRemoved: boolean; verdict: "improved" | "unresolved" | "inconclusive" };
  error?: string; errorStep?: string; attempts?: number; executionVersion?: number;
  executionAttemptsAt?: number[];
};
export const nextLabStage = (stage: LabStage): LabStage | undefined => labStages[labStages.indexOf(stage) + 1];

export function compareLabScans(baseline: LabScan, after: LabScan, targetKey: string, validated: boolean): NonNullable<LabRecord["comparison"]> {
  const beforeKeys = new Set(baseline.findings.map(f => f.findingKey));
  const afterKeys = new Set(after.findings.map(f => f.findingKey));
  const removed = baseline.findings.filter(f => !afterKeys.has(f.findingKey));
  const remaining = after.findings.filter(f => beforeKeys.has(f.findingKey));
  const added = after.findings.filter(f => !beforeKeys.has(f.findingKey));
  const targetRemoved = beforeKeys.has(targetKey) && !afterKeys.has(targetKey);
  const equalScope = [...baseline.files].sort().join("\n") === [...after.files].sort().join("\n");
  const newQuantum = added.some(f => f.quantumVulnerable);
  const beforeRisk = baseline.findings.filter(f => f.quantumVulnerable).length;
  const afterRisk = after.findings.filter(f => f.quantumVulnerable).length;
  // A negative scan is evidence within the bounded scope, not security certification.
  const verdict = !validated || !equalScope || baseline.incomplete || after.incomplete || !beforeKeys.has(targetKey)
    ? "inconclusive" : targetRemoved && !newQuantum && afterRisk < beforeRisk ? "improved" : "unresolved";
  return { removed, remaining, added, targetRemoved, verdict };
}
