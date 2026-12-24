import { describe, expect, it } from "vitest";
import { compileMigrationTasks, hasBlockingMigrationTasks } from "./compiler";

describe("migration strategy compiler", () => {
  it("compiles dependency, caller and protocol review tasks", () => {
    const tasks = compileMigrationTasks({
      path: "src/crypto.ts",
      source: 'import crypto from "node:crypto";\nexport function deriveKey() { return crypto.createECDH("prime256v1"); }',
      manifest: JSON.stringify({ dependencies: {}, devDependencies: {} }),
      strategy: { target: "ML-KEM-768 hybrid key establishment", rationale: "test", validationGates: [] },
    });
    expect(tasks.map(task => task.id)).toEqual(expect.arrayContaining([
      "role-confirmation", "dependency-provider", "caller-impact",
      "protocol-compatibility", "transformation-scope", "execution-readiness",
    ]));
    expect(tasks.find(task => task.id === "dependency-provider")?.status).toBe("required");
    expect(tasks.find(task => task.id === "protocol-compatibility")?.status).toBe("blocked");
    expect(hasBlockingMigrationTasks(tasks)).toBe(true);
  });

  it("does not claim that a single-file ECDH edit implements hybrid key establishment", () => {
    const tasks = compileMigrationTasks({
      path: "src/keys.ts",
      source: 'const key = createECDH("prime256v1");',
      strategy: { target: "ML-KEM-768 hybrid key establishment", rationale: "test", validationGates: [] },
    });
    const readiness = tasks.find(task => task.id === "execution-readiness");
    expect(readiness?.status).toBe("blocked");
    expect(readiness?.blocking).toBe(true);
  });

  it("does not block non-protocol transformations solely because caller coverage is incomplete", () => {
    const tasks = compileMigrationTasks({
      path: "src/hash.ts",
      source: "export function digest(value: string) { return value; }",
      strategy: { target: "SHA-256", rationale: "test", validationGates: [] },
    });
    expect(tasks.find(task => task.id === "caller-impact")?.detail).toContain("External/public consumers still require review");
    expect(hasBlockingMigrationTasks(tasks)).toBe(false);
  });
});
