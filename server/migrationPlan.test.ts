import { beforeEach, describe, expect, it, vi } from "vitest";
import { decodeMigrationPlan, moscaAssumptionKeys } from "../shared/migrationPlan";
import { updateMigrationPlan } from "./ecdat";
import { getDb } from "./db";
vi.mock("./db", () => ({ getDb: vi.fn() }));
describe("scan-scoped migration metadata", () => {
  it("keeps planning metadata separate from repository evidence", () => {
    const createdAt = new Date("2026-12-23T00:00:00Z");
    expect(decodeMigrationPlan([
      { assumptionKey: "repository-coverage", value: "incomplete", createdAt },
      { assumptionKey: "migration-plan:f1", value: "In Progress", createdAt },
      { assumptionKey: "migration-plan:f2", value: "invalid", createdAt },
    ])).toEqual([{ findingKey: "f1", status: "In Progress", addedAt: +createdAt }]);
    expect(moscaAssumptionKeys).not.toContain("repository-coverage");
  });
  it("does not mutate an assessment not owned by the authenticated user", async () => {
    const remove = vi.fn(), insert = vi.fn();
    const tx = { select: () => ({ from: () => ({ where: () => ({ for: async () => [] }) }) }), delete: remove, insert };
    vi.mocked(getDb).mockResolvedValue({ transaction: async (fn: (tx: any) => unknown) => fn(tx) } as never);
    await expect(updateMigrationPlan(7, { scanKey: "other-account", findingKey: "f1", status: "Planned" })).rejects.toThrow("Assessment not found");
    expect(remove).not.toHaveBeenCalled(); expect(insert).not.toHaveBeenCalled();
  });
  it("rejects a finding from a different assessment even when the requested scan is owned", async () => {
    const remove = vi.fn(), insert = vi.fn();
    const tx = { select: () => ({ from: () => ({ where: () => ({ for: async () => [{ scanKey: "own" }], limit: async () => [] }) }) }), delete: remove, insert };
    vi.mocked(getDb).mockResolvedValue({ transaction: async (fn: (tx: any) => unknown) => fn(tx) } as never);
    await expect(updateMigrationPlan(7, { scanKey: "own", findingKey: "other-finding", status: "Complete" })).rejects.toThrow("Finding does not belong");
    expect(remove).not.toHaveBeenCalled(); expect(insert).not.toHaveBeenCalled();
  });
});
