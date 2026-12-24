import { useMemo, useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { EcdatHeader } from "@/components/EcdatHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { WorkspaceState } from "@/components/WorkspaceState";
import { Badge } from "@/components/ui/badge";
import { startLogin } from "@/const";
import { useActiveEcdatScan } from "@/hooks/useActiveEcdatScan";
import { type ScenarioId } from "@/lib/ecdatUi";
import { isStaticDeployment } from "@/lib/staticDemo";
import { staticScenarioCatalog } from "@/lib/staticDemoData";
import { trpc } from "@/lib/trpc";
import { ArrowRight, GitBranch, History, LoaderCircle, Play, Plus, ScanSearch, ShieldAlert } from "lucide-react";
import { useLocation } from "wouter";
import { toast } from "sonner";

export default function Home() {
  const [scenario, setScenario] = useState<ScenarioId>("python-web");
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [scanError, setScanError] = useState("");
  const [showNewScan, setShowNewScan] = useState(false);
  const { isAuthenticated, loading: authLoading, user } = useAuth();
  const diagnostics = trpc.system.diagnostics.useQuery(undefined, { enabled:false, retry:false });
  const active = useActiveEcdatScan();
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const { data: remoteCatalog = [] } = trpc.ecdat.scenarioCatalog.useQuery(undefined, { enabled: !isStaticDeployment && isAuthenticated });
  const catalog = isStaticDeployment ? staticScenarioCatalog : remoteCatalog;
  const scenarios = useMemo(() => catalog, [catalog]);
  const recent = active.recentScans.slice(0, 5);
  const onScanSaved = async (detail: { scan: { scanKey: string } }) => {
    window.localStorage.setItem("ecdat-last-scan", detail.scan.scanKey);
    await utils.ecdat.scans.invalidate();
    await utils.ecdat.detail.invalidate();
    setShowNewScan(false);
    toast.success("Scan saved to your history.");
    setLocation("/inventory");
  };
  const demo = trpc.ecdat.runDemo.useMutation({ onSuccess: onScanSaved, onError: error => setScanError(error.message) });
  const repository = trpc.ecdat.scanRepository.useMutation({
    onSuccess: result => result.status === "completed" ? void onScanSaved(result.detail) : setScanError(result.message),
    onError: error => setScanError(error.message),
  });
  const busy = demo.isPending || repository.isPending;
  const hasUrl = repositoryUrl.trim().length > 0;
  const validRepository = /^https:\/\/github\.com\/[^/]+\/[^/]+\/?$/i.test(repositoryUrl.trim());
  const activity = [
    ...(active.repositoryOutcome?.coverageIncomplete ? [{ tone: "warning", title: "Discovery coverage is incomplete", detail: "Review the inspected scope before relying on the assessment." }] : []),
    ...(active.hndlCount > 0 ? [{ tone: "warning", title: "Potential HNDL signals need review", detail: `${active.hndlCount} findings qualify under the current planning inputs.` }] : []),
    ...(active.recommendations.length > 0 ? [{ tone: "signal", title: "Migration candidates available", detail: `${active.recommendations.length} candidate paths generated from observed findings.` }] : []),
    ...(active.usingSavedScan && active.totalAssets > 0 ? [{ tone: "success", title: "Assessment context active", detail: `${active.displayName} · ${active.totalAssets} observed assets · ${active.findings.length} findings` }] : []),
  ].slice(0, 3);

  function startScan() {
    if (!isAuthenticated) return startLogin();
    setScanError("");
    if (hasUrl) {
      if (!validRepository) return setScanError("Enter a public GitHub repository URL in the format https://github.com/owner/repository.");
      repository.mutate({ repositoryUrl: repositoryUrl.trim() });
      return;
    }
    demo.mutate({ scenario });
  }

  function reopen(scanKey: string) {
    window.localStorage.setItem("ecdat-last-scan", scanKey);
    setLocation("/inventory");
  }

  if (active.hasError) return <WorkspaceState state="error" title="Workspace unavailable" description="The active assessment could not be loaded." onRetry={() => void active.retry()} />;
  if (active.isLoading && !active.recentScans.length) return <WorkspaceState state="loading" title="Loading workspace" description="Resolving your saved assessments." />;

  const scannerMetadata = active.detail.data?.assumptions.filter(row => ["repository-branch", "repository-commit", "repository-scanned-files", "repository-skipped-files", "repository-excluded-files"].includes(row.assumptionKey)) ?? [];
  const metrics = [
    { label: "Crypto assets", value: active.totalAssets, path: "/inventory", tone: "" },
    { label: "Critical", value: active.criticalCount, path: "/inventory?risk=Critical", tone: "critical" },
    { label: "High risk", value: active.findings.filter(f => f.riskLevel === "High").length, path: "/inventory?risk=High", tone: "high" },
    { label: "Quantum vulnerable", value: active.quantumVulnerableCount, path: "/inventory?quantum=vulnerable", tone: "high" },
    { label: "Potential HNDL", value: active.hndlCount, path: "/inventory?hndl=qualified", tone: "medium" },
    { label: "PQC planning score", value: active.usingSavedScan && active.repositoryOutcome?.outcome.readinessApplicable !== false ? `${active.quantumReadiness}%` : "—", path: "/pqc-dashboard", tone: "" },
  ];
  const priority = { Critical: 0, High: 1, Medium: 2, Low: 3 } as Record<string, number>;
  const topFindings = [...active.findings].sort((a, b) => (priority[a.riskLevel] ?? 4) - (priority[b.riskLevel] ?? 4)).slice(0, 6);
  return <div className="ecdat-home">
    <div className="ecdat-page-actions"><EcdatHeader eyebrow="Workspace" title="Command Center" description="Review your active assessment and saved scans." /><Button data-tour="home-new-scan" onClick={() => setShowNewScan(true)}><Plus className="h-4 w-4" />New scan</Button></div>
    {user?.role === "admin" && <details className="ecdat-panel mb-4 p-4">
      <summary className="cursor-pointer">Service health</summary>
      <p className="my-2 text-sm">Checks table access and provider connectivity. No AI generation or sandbox job runs.</p>
      <Button size="sm" disabled={diagnostics.isFetching} onClick={()=>void diagnostics.refetch()}>{diagnostics.isFetching?"Checking…":"Check services"}</Button>
      {diagnostics.isError ? <p role="alert">Service check failed. Retry after refreshing your session.</p> : diagnostics.data && <div className="mt-3 flex flex-wrap gap-3 text-sm">
        {Object.entries(diagnostics.data).map(([name,status])=><span key={name} className="capitalize">{name} · {String(status)}</span>)}
        <time>{new Date(diagnostics.dataUpdatedAt).toLocaleTimeString()}</time>
      </div>}
    </details>}
    <section className="ecdat-panel" data-tour="home-metrics">
      <div className="ecdat-panel-heading"><div className="min-w-0"><h2 className="truncate">{active.displayName}</h2><span className="ecdat-label">{active.usingSavedScan ? (active.isDemo ? "Saved demonstration · not a live scan" : "Saved repository assessment") : "No assessment yet — start a scan"}</span></div><Button variant="outline" size="sm" onClick={() => setLocation("/inventory")}>Inventory <ArrowRight /></Button></div>
      <div className="ecdat-metric-strip">{metrics.map(metric => <button key={metric.label} className="ecdat-metric" onClick={() => setLocation(metric.path)}><span>{metric.label}</span><strong data-risk={metric.tone}>{active.usingSavedScan ? metric.value : "—"}</strong></button>)}</div>
    </section>
    {scannerMetadata.length > 0 && <section className="ecdat-panel"><div className="ecdat-panel-heading"><h2>Discovery scope</h2><span className="ecdat-label">Bounded static analysis</span></div><div className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-3">{scannerMetadata.map(row => <div key={row.assumptionKey}><p className="ecdat-label">{row.label}</p><p className="break-all">{row.value}</p></div>)}</div></section>}
    {active.repositoryOutcome?.coverageIncomplete && <div className="ecdat-warning"><ShieldAlert className="h-4 w-4 shrink-0" />Discovery coverage is incomplete. Review the inspected scope before relying on this assessment.</div>}
    <div className="ecdat-overview-grid">
      <section className="ecdat-panel min-w-0"><div className="ecdat-panel-heading"><h2>Priority findings</h2><Button variant="ghost" size="sm" onClick={() => setLocation("/inventory")}>View inventory <ArrowRight /></Button></div>
        {topFindings.length ? <div className="ecdat-table-scroll"><table className="ecdat-data-table"><thead><tr><th>Risk</th><th>Asset</th><th>Algorithm</th><th>Confidence</th></tr></thead><tbody>{topFindings.map(f => <tr key={f.findingKey}><td><span className="ecdat-risk" data-risk={f.riskLevel.toLowerCase()}>{f.riskLevel}</span></td><td><button className="ecdat-table-link" onClick={() => setLocation(`/inventory?finding=${encodeURIComponent(f.findingKey)}`)}>{f.assetName}</button></td><td className="font-mono">{f.algorithm}</td><td>{f.confidence}%</td></tr>)}</tbody></table></div> : <p className="ecdat-empty">No findings in this assessment.</p>}
      </section>
      <section className="ecdat-panel min-w-0"><div className="ecdat-panel-heading"><h2>Assessment activity</h2></div>{activity.length ? <div className="ecdat-activity-list">{activity.map(item => <div key={item.title}><span className="ecdat-activity-dot" data-tone={item.tone} /><div><strong>{item.title}</strong><p>{item.detail}</p></div></div>)}</div> : <p className="ecdat-empty">No assessment activity yet.</p>}</section>
    </div>
    <section data-tour="home-history" className="ecdat-panel"><div className="ecdat-panel-heading"><h2>Recent scans</h2><Button variant="ghost" size="sm" onClick={() => setLocation("/history")}>View history <ArrowRight /></Button></div>
      {recent.length ? <div className="ecdat-table-scroll"><table className="ecdat-data-table"><thead><tr><th>Assessment</th><th>Created</th><th>Assets</th><th>Critical</th><th>Status</th><th></th></tr></thead><tbody>{recent.map(scan => <tr key={scan.scanKey}><td><button className="ecdat-table-link flex items-center gap-2" onClick={() => reopen(scan.scanKey)}><GitBranch className="h-4 w-4 shrink-0" />{scan.displayName}</button></td><td>{new Date(scan.createdAt).toLocaleDateString()}</td><td>{scan.totalAssets}</td><td>{scan.criticalCount}</td><td><Badge variant="outline">{scan.status}</Badge></td><td><Button variant="ghost" size="sm" onClick={() => reopen(scan.scanKey)}>Open <ArrowRight /></Button></td></tr>)}</tbody></table></div> : <div className="ecdat-empty"><History className="h-5 w-5" /><p>No saved scans yet.</p><Button variant="outline" size="sm" onClick={() => setShowNewScan(true)}>Start your first scan</Button></div>}
    </section>
    <Dialog open={showNewScan} onOpenChange={open => { if (!busy) setShowNewScan(open); }}>
      <DialogContent className="ecdat-scan-dialog max-w-lg">
        <DialogHeader><DialogTitle>New scan</DialogTitle><DialogDescription>Analyze a public GitHub repository or select a demonstration scenario. Source code is not executed.</DialogDescription></DialogHeader>
        <label className="text-sm font-medium" htmlFor="repository-url">GitHub repository URL (optional)</label>
        <Input id="repository-url" value={repositoryUrl} disabled={busy} onChange={event => setRepositoryUrl(event.target.value)} placeholder="https://github.com/owner/repository" />
        {!hasUrl && <div className="grid grid-cols-2 gap-2">{scenarios.map(item => <button type="button" disabled={busy} key={item.id} onClick={() => setScenario(item.id as ScenarioId)} aria-pressed={scenario === item.id} className="ecdat-scenario-choice">{item.label}</button>)}</div>}
        {scanError && <p role="alert" className="ecdat-warning">{scanError}</p>}
        <div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={() => setShowNewScan(false)}>Cancel</Button><Button onClick={startScan} disabled={busy || authLoading || (!hasUrl && !scenarios.length)}>{busy ? <><LoaderCircle className="animate-spin" />Scanning…</> : <><Play />{isAuthenticated ? "Start scan" : "Sign in to scan"}</>}</Button></div>
      </DialogContent>
    </Dialog>
  </div>;
}
