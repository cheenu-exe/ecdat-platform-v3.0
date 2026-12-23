// Namespaced scan-owned metadata; stored in the existing Supabase assumptions table.
export const migrationPlanPrefix = "migration-plan:";
export const migrationPlanStatuses = ["Planned", "In Progress", "Complete", "Dismissed"] as const;
export type MigrationPlanStatus = typeof migrationPlanStatuses[number];
export type MigrationPlanRecord = { findingKey: string; status: MigrationPlanStatus; addedAt: number };
export const moscaAssumptionKeys = ["data-lifetime", "migration-time", "crqc-horizon"] as const;
export function decodeMigrationPlan(rows: Array<{ assumptionKey: string; value: string; createdAt: Date }>): MigrationPlanRecord[] {
  return rows.flatMap(row => {
    if (!row.assumptionKey.startsWith(migrationPlanPrefix) || !migrationPlanStatuses.includes(row.value as MigrationPlanStatus)) return [];
    return [{ findingKey: row.assumptionKey.slice(migrationPlanPrefix.length), status: row.value as MigrationPlanStatus, addedAt: new Date(row.createdAt).getTime() }];
  });
}
