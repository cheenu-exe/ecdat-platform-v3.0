import { useState } from "react";
import { useLocation, useRoute } from "wouter";
import { ArrowLeft, ArrowRight, RefreshCw, ShieldAlert } from "lucide-react";
import { EcdatHeader } from "@/components/EcdatHeader";
import { WorkspaceState } from "@/components/WorkspaceState";
import { Button } from "@/components/ui/button";
import { useActiveEcdatScan } from "@/hooks/useActiveEcdatScan";
import { trpc } from "@/lib/trpc";
import { outcomeFromRepositoryScan } from "@/lib/repositoryOutcome";

export default function RemediationLab() {
  const [, route] = useRoute("/remediation-lab/:scanId/:findingId");
  const workspace = useActiveEcdatScan();
  const finding = workspace.findings.find(f => f.findingKey === route?.findingId);
  if (workspace.hasError) return <WorkspaceState state="error" title="Assessment unavailable" description="Unable to retrieve the requested assessment." onRetry={() => void workspace.retry()} />;
  if (workspace.isLoading) return <WorkspaceState state="loading" title="Loading finding" description="Retrieving the selected evidence." />;
  if (!route || !workspace.usingSavedScan || !finding || workspace.scanKey !== route.scanId) return <WorkspaceState state="empty" title="Finding unavailable" description="This finding does not belong to the requested assessment or is no longer available." />;
  return <RemediationReview key={route.scanId + ":" + route.findingId} workspace={workspace} finding={finding} />;
}

function RemediationReview({ workspace, finding }: { workspace: ReturnType<typeof useActiveEcdatScan>; finding: ReturnType<typeof useActiveEcdatScan>["findings"][number] }) {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const [reviewed, setReviewed] = useState(false);
  const rescan = trpc.ecdat.scanRepository.useMutation({ onSuccess: () => void utils.ecdat.scans.invalidate() });
  const recommendation = workspace.recommendations.find(r => r.findingKey === finding.findingKey);
  const repository = workspace.detail.data?.scan.repositoryUrl;
  const canRescan = !workspace.isDemo && Boolean(repository);
  const result = rescan.data?.status === "completed" ? rescan.data.detail : undefined;
  const stillDetected = result?.findings.some(f => f.findingKey === finding.findingKey);
  const coverage = result ? outcomeFromRepositoryScan({ isRepositoryScan: true, assumptions: result.assumptions, findings: result.findings }) : undefined;
  return <div className="space-y-4">
    <div className="ecdat-page-actions"><EcdatHeader eyebrow="Remediation" title="Remediation review" description="Review retained evidence, plan a change and compare a new repository assessment." /><Button variant="outline" onClick={() => navigate("/remediation-queue/" + encodeURIComponent(workspace.scanKey!))}><ArrowLeft /> Queue</Button></div>
    <div className="ecdat-warning"><ShieldAlert className="h-4 w-4 shrink-0" />{workspace.isDemo ? "Saved demonstration. No live repository exists to verify." : "Read-only static analysis. ECDAT does not apply patches, execute repository code, run builds or certify remediation."}</div>
    <section data-tour="lab-evidence" className="ecdat-panel"><div className="ecdat-panel-heading"><h2>1. Observed evidence</h2><span className="ecdat-risk" data-risk={finding.riskLevel.toLowerCase()}>{finding.riskLevel}</span></div><div className="grid gap-3 p-4 sm:grid-cols-2">{[["Asset",finding.assetName],["Algorithm",finding.algorithm],["Location",finding.sourceLocation],["Confidence",finding.confidence + "%"],["Evidence",finding.evidence],["Provenance",finding.provenance]].map(([label,value]) => <div key={label} className="min-w-0"><p className="ecdat-label">{label}</p><p className="break-words">{value}</p></div>)}</div></section>
    <section data-tour="lab-review" className="ecdat-panel"><div className="ecdat-panel-heading"><h2>2. Proposed change and review</h2></div><div className="space-y-3 p-4">{recommendation ? <><h3 className="font-semibold">{recommendation.candidate}</h3><p>{recommendation.migrationNotes}</p><p className="ecdat-label">Compatibility: {recommendation.compatibility}</p><p className="ecdat-label">{recommendation.indicativeEffort} · {recommendation.indicativeLatency}</p></> : <p>No generated recommendation exists for this finding. Review it manually.</p>}<label className="flex gap-2 items-start"><input className="mt-1" type="checkbox" checked={reviewed} onChange={e => setReviewed(e.target.checked)} /><span>I have reviewed the evidence and understand that source changes and tests must be performed independently. <span className="ecdat-label">(Current review session only)</span></span></label></div></section>
    <section data-tour="lab-rescan" className="ecdat-panel"><div className="ecdat-panel-heading"><h2>3. Rescan and compare</h2><Button disabled={!reviewed || !canRescan || rescan.isPending} onClick={() => repository && rescan.mutate({ repositoryUrl: repository })}><RefreshCw className={rescan.isPending ? "animate-spin" : ""} />{rescan.isPending ? "Scanning repository…" : "Run new assessment"}</Button></div><div className="space-y-3 p-4"><p className="ecdat-label">A new scan is saved separately. It does not change the original finding or mark it resolved.</p>{rescan.isError && <p role="alert" className="ecdat-warning">The new assessment failed. The original assessment remains unchanged.</p>}{rescan.data?.status === "unavailable" && <p role="alert" className="ecdat-warning">{rescan.data.message}</p>}{result && <div className="space-y-2"><h3 className="font-semibold">{stillDetected ? "Finding still detected" : "Pattern not detected in the new sampled scope"}</h3><p>{stillDetected ? "The same finding key was reported again." : "Absence of a match is not proof of resolution. Files may have moved or been excluded; independent verification is required."}</p><p className="ecdat-label">{coverage?.coverageIncomplete ? "New assessment coverage is incomplete." : "New assessment covers supported, bounded static-analysis scope only."}</p><Button variant="outline" onClick={() => { try { localStorage.setItem("ecdat-last-scan", result.scan.scanKey); } catch {} navigate("/inventory"); }}>Open saved rescan <ArrowRight /></Button></div>}</div></section>
  </div>;
}
