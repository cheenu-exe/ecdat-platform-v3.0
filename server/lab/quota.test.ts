import { describe, expect, it } from "vitest";
import { countsAsExecution, executionBudget, LAB_EXECUTION_LIMIT, LAB_WINDOW_MS, recentExecutionAttempts } from "./quota";

describe("remediation execution quota", () => {
  const now = 2 * LAB_WINDOW_MS;
  it("does not charge draft creation or local approval and comparison", () => {
    for (const stage of ["select", "plan", "verify"] as const) expect(countsAsExecution(stage)).toBe(false);
    for (const stage of ["clone", "recommend", "patch", "build", "rescan"] as const) expect(countsAsExecution(stage)).toBe(true);
  });
  it("does not treat legacy drafts as execution attempts", () => {
    expect(executionBudget([undefined, null, undefined], now)).toEqual({used:0,retryAt:null});
  });
  it("counts all recent claims across jobs, including repeated failures", () => {
    const attempts = Array.from({length:LAB_EXECUTION_LIMIT}, (_, i) => now - 1000 + i);
    expect(executionBudget([attempts.slice(0, 12), attempts.slice(12)], now)).toEqual({used:LAB_EXECUTION_LIMIT,retryAt:attempts[0]!+LAB_WINDOW_MS});
  });
  it("expires attempts precisely at 24 hours", () => {
    expect(recentExecutionAttempts([now-LAB_WINDOW_MS,now-LAB_WINDOW_MS+1,now,now+1],now)).toEqual([now-LAB_WINDOW_MS+1,now]);
  });
  it("calculates the next available slot when more than the cap is stored", () => {
    const attempts = Array.from({length:LAB_EXECUTION_LIMIT+2}, (_, i) => now - 1000 + i);
    expect(executionBudget([attempts],now).retryAt).toBe(attempts[2]!+LAB_WINDOW_MS);
  });
});
