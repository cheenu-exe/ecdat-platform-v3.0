import type { LabStage } from "../../shared/remediationEngine";

export const LAB_WINDOW_MS = 24 * 60 * 60 * 1000;
export const LAB_DRAFT_LIMIT = 30;
export const LAB_EXECUTION_LIMIT = 24;

export function countsAsExecution(stage: LabStage): boolean {
  return stage === "clone" || stage === "recommend" || stage === "patch" || stage === "build" || stage === "rescan";
}

export function recentExecutionAttempts(timestamps: number[] | null | undefined, now: number): number[] {
  return (timestamps ?? []).filter(t => Number.isFinite(t) && t > now - LAB_WINDOW_MS && t <= now);
}

export function executionBudget(ledgers: (number[] | null | undefined)[], now: number) {
  const attempts = ledgers.flatMap(timestamps => recentExecutionAttempts(timestamps, now)).sort((a, b) => a - b);
  return {
    used: attempts.length,
    retryAt: attempts.length >= LAB_EXECUTION_LIMIT
      ? attempts[attempts.length - LAB_EXECUTION_LIMIT]! + LAB_WINDOW_MS
      : null,
  };
}
