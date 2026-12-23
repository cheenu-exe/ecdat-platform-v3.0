import { useState } from "react";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import type { useActiveEcdatScan } from "@/hooks/useActiveEcdatScan";

export function PlanningAssumptions({ workspace }: { workspace: ReturnType<typeof useActiveEcdatScan> }) {
  const assumptions = workspace.detail.data?.assumptions ?? [];
  const read = (key: string) => { const row = assumptions.find(a => a.assumptionKey === key); return row?.userConfirmed ? row.value : ""; };
  const [lifetime, setLifetime] = useState(() => read("data-lifetime"));
  const [migration, setMigration] = useState(() => read("migration-time"));
  const [horizon, setHorizon] = useState(() => read("crqc-horizon"));
  const utils = trpc.useUtils();
  const save = trpc.ecdat.saveMoscaAssumptions.useMutation({ onSuccess: detail => { utils.ecdat.detail.setData({scanKey: detail.scan.scanKey}, detail); void utils.ecdat.scans.invalidate(); } });
  const valid = [lifetime, migration, horizon].every(v => v.trim() && Number.isFinite(Number(v)) && Number(v) >= 1) && Number(lifetime) <= 100 && Number(migration) <= 120 && Number(horizon) <= 100;
  if (!workspace.usingSavedScan || !workspace.scanKey) return null;
  return <section className="ecdat-panel"><div className="ecdat-panel-heading"><h2>Planning assumptions</h2><span className="ecdat-label">User-declared estimates</span></div><form className="space-y-3 p-4" onSubmit={event => { event.preventDefault(); if (valid && workspace.scanKey) save.mutate({ scanKey: workspace.scanKey, dataLifetimeYears: Number(lifetime), migrationMonths: Number(migration), crqcHorizonYears: Number(horizon) }); }}><p className="ecdat-label">These estimates update planning risk and HNDL indicators, not observed source evidence. No value is inferred automatically from unknown data sensitivity.</p><div className="grid gap-3 sm:grid-cols-3">{([{label:"Data lifetime (years)", value:lifetime, set:setLifetime,max:100},{label:"Migration duration (months)",value:migration,set:setMigration,max:120},{label:"Quantum threat horizon (years)",value:horizon,set:setHorizon,max:100}]).map(item => <label key={item.label} className="grid gap-1"><span>{item.label}</span><input required type="number" min={1} max={item.max} value={item.value} onChange={e => item.set(e.target.value)} className="rounded-md border px-2 bg-background" /></label>)}</div><Button disabled={!valid || save.isPending} type="submit">{save.isPending ? "Saving…" : "Save assumptions"}</Button>{save.isError && <p role="alert" className="ecdat-warning">Could not save planning assumptions.</p>}{save.isSuccess && <p role="status">Planning assumptions saved and risk counts recalculated.</p>}</form></section>;
}
