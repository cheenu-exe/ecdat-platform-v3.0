import { describe, expect, it } from "vitest";
import { prioritizeFinding } from "./ecdatCopilot";
describe("lab AI finding context", () => {
  it("includes the selected finding before the scan context is truncated", () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ findingKey: `finding-${i}` }));
    expect(prioritizeFinding(rows, "finding-29").slice(0, 12)[0]?.findingKey).toBe("finding-29");
    expect(prioritizeFinding(rows, "not-owned")).toEqual(rows);
    expect(rows[0]?.findingKey).toBe("finding-0");
  });
});
