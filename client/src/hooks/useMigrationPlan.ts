import { useActiveEcdatScan } from "./useActiveEcdatScan";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import type { MigrationCandidate } from "@/lib/migrationInsights";
import type { MigrationItem } from "@/lib/migrationStore";
import type { MigrationPlanStatus } from "@shared/migrationPlan";

export function useMigrationPlan(workspace: ReturnType<typeof useActiveEcdatScan>, candidates: MigrationCandidate[]) {
  const utils = trpc.useUtils();
  const mutation = trpc.ecdat.updateMigrationPlan.useMutation({
    onSuccess: (plan, input) => {
      utils.ecdat.detail.setData({ scanKey: input.scanKey }, previous => previous ? { ...previous, migrationPlan: plan } : previous);
      void utils.ecdat.detail.invalidate({ scanKey: input.scanKey });
    },
    onError: () => toast.error("Migration status was not saved. Please retry."),
  });
  const records = workspace.usingSavedScan ? workspace.detail.data?.migrationPlan ?? [] : [];
  const items: MigrationItem[] = records.flatMap(record => {
    const candidate = candidates.find(c => c.finding.findingKey === record.findingKey);
    if (!candidate || record.status === "Dismissed" || record.status === "Discovered") return [];
    return [{ findingKey: record.findingKey, assetName: candidate.finding.assetName, algorithm: candidate.finding.algorithm, candidate: candidate.recommendation.candidate, priority: candidate.priorityBand, complexity: candidate.recommendation.indicativeEffort, status: record.status, addedAt: record.addedAt }];
  });
  const dismissedFindingKeys = records.filter(record => record.status === "Dismissed").map(record => record.findingKey);
  const scanKey = workspace.usingSavedScan ? workspace.scanKey : undefined;
  const change = (findingKey: string, status: Exclude<MigrationPlanStatus, "Discovered"> | "Remove") => {
    if (!scanKey) return toast.error("Save an assessment before changing its migration plan.");
    if (mutation.isPending) return;
    mutation.mutate({ scanKey, clear: false, findingKey, status });
  };
  const clear = () => {
    if (scanKey && !mutation.isPending) mutation.mutate({ scanKey, clear: true });
  };
  return { items, dismissedFindingKeys, change, clear, pending: mutation.isPending, warning: mutation.isError ? "The last change could not be saved. Your persisted plan is unchanged." : !scanKey ? "Save an assessment to start tracking migration status." : null };
}
