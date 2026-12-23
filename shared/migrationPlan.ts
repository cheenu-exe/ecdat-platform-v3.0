// Namespaced scan-owned metadata; stored in the existing Supabase assumptions table.
export const migrationPlanPrefix = "migration-plan:";
export const migrationPlanStatuses = ["Planned", "In Progress", "Complete", "Dismissed", "Discovered"] as const;
export type MigrationPlanStatus = typeof migrationPlanStatuses[number];
export type MigrationPlanRecord = { findingKey: string; status: MigrationPlanStatus; addedAt: number };
export const moscaAssumptionKeys = ["data-lifetime", "migration-time", "crqc-horizon"] as const;
export function decodeMigrationPlan(rows: Array<{ assumptionKey: string; value: string; createdAt: Date }>): MigrationPlanRecord[] {
  return rows.flatMap(row => {
    if (!row.assumptionKey.startsWith(migrationPlanPrefix) || !migrationPlanStatuses.includes(row.value as MigrationPlanStatus)) return [];
    return [{ findingKey: row.assumptionKey.slice(migrationPlanPrefix.length), status: row.value as MigrationPlanStatus, addedAt: new Date(row.createdAt).getTime() }];
  });
}

/** Generated drafts never imply operator approval; persisted statuses override them. */
export function resolveMigrationPlan(candidateKeys: string[], rows: MigrationPlanRecord[], createdAt: Date): MigrationPlanRecord[] {
  const overrides = new Map(rows.map(row => [row.findingKey, row]));
  return Array.from(new Set(candidateKeys)).map(findingKey => overrides.get(findingKey) ?? {
    findingKey, status: "Planned", addedAt: +createdAt,
  });
}

export type FindingMigrationStrategy = {
  findingKey: string;
  assetName: string;
  algorithm: string;
  kind: "migration" | "review" | "monitor";
  target: string;
  rationale: string;
  sourceLocation: string;
  steps: { title: string; detail: string }[];
  validationGates: string[];
};
