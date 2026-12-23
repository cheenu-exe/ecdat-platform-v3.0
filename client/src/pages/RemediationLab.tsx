import { lazy, Suspense, useState } from "react";
import { Link, useLocation, useRoute } from "wouter";
import { ArrowLeft, ArrowRight, CheckCircle2, Download, FlaskConical, RefreshCw, ShieldAlert, Sparkles, ClipboardList, FileSearch, ListChecks, Route, ShieldCheck } from "lucide-react";
import { EcdatHeader } from "@/components/EcdatHeader";
import { WorkspaceState } from "@/components/WorkspaceState";
import { Button } from "@/components/ui/button";
import { useActiveEcdatScan } from "@/hooks/useActiveEcdatScan";
import { trpc } from "@/lib/trpc";
import { outcomeFromRepositoryScan } from "@/lib/repositoryOutcome";
import { labCheckOptions, recordedCommit, rescanFindingStatus, type LabCheckKind } from "@/lib/remediationReview";

const CopilotPanel = lazy(() => import("@/components/CopilotPanel").then(module => ({ default: module.CopilotPanel })));

const labSections = [
  ["lab-evidence", "Evidence", FileSearch],
  ["lab-plan", "Migration plan", Route],
  ["lab-review", "Review", ClipboardList],
  ["lab-validation", "Validate", FlaskConical],
  ["lab-rescan", "Verify", ShieldCheck],
] as const;

type Validation = { state: "passed" | "failed"; description: string; durationMs: number };
type Stage = typeof labSections[number][0];

export default function RemediationLab() {
  const [, route] = useRoute("/remediation-lab/:scanId/:findingId");
  const workspace = useActiveEcdatScan();
  const finding = workspace.findings.find(f => f.findingKey === route?.findingId);
  if (workspace.hasError) return <div><WorkspaceState state="error" title="Assessment unavailable" description="Unable to retrieve this saved assessment. It may have been removed or the service may be temporarily unavailable." onRetry={() => void workspace.retry()} /><div className="flex justify-center"><Link href="/remediation-queue">Return to remediation queue</Link></div></div>;
  if (workspace.isLoading) return <WorkspaceState state="loading" title="Loading finding" description="Retrieving the selected evidence." />;
  if (!route || !workspace.usingSavedScan || !finding || workspace.scanKey !== route.scanId) return <div><WorkspaceState state="empty" title="Finding unavailable" description="Select a finding belonging to an available saved assessment." /><div className="flex justify-center"><Link href="/remediation-queue">Choose a finding in the queue</Link></div></div>;
  return <RemediationReview key={route.scanId + ":" + route.findingId} workspace={workspace} finding={finding} />;
}

function RemediationReview({ workspace, finding }: { workspace: ReturnType<typeof useActiveEcdatScan>; finding: ReturnType<typeof useActiveEcdatScan>["findings"][number] }) {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const [reviewed, setReviewed] = useState(false);
  const [stage, setStage] = useState<Stage>("lab-evidence");
  const [analystOpen, setAnalystOpen] = useState(true);
  const goToSection = (id: Stage) => setStage(id);
  const [check, setCheck] = useState<Validation | null>(null);
  const [checking, setChecking] = useState(false);
  const rescan = trpc.ecdat.scanRepository.useMutation({ onSuccess: async response => {
    if (response.status === "completed") {
      utils.ecdat.detail.setData({ scanKey: response.detail.scan.scanKey }, response.detail);
      await utils.ecdat.scans.invalidate();
    }
  } });
  const recommendation = workspace.recommendations.find(r => r.findingKey === finding.findingKey);
  const options = labCheckOptions(recommendation?.candidate);
  const [selectedCheck, setSelectedCheck] = useState<LabCheckKind | null>(null);
  const kind = selectedCheck && options.includes(selectedCheck) ? selectedCheck : options[0] ?? null;
  const repository = workspace.detail.data?.scan.repositoryUrl;
  const canRescan = !workspace.isDemo && Boolean(repository);
  const result = rescan.data?.status === "completed" ? rescan.data.detail : undefined;
  const coverage = result ? outcomeFromRepositoryScan({ isRepositoryScan: true, assumptions: result.assumptions, findings: result.findings }) : undefined;
  const comparison = result ? rescanFindingStatus(finding.findingKey, result.findings, coverage?.coverageIncomplete ?? true) : null;
  const originalCommit = recordedCommit(workspace.detail.data?.assumptions);
  const latestCommit = recordedCommit(result?.assumptions);
  const sameRevision = Boolean(originalCommit && latestCommit && originalCommit === latestCommit);
  const comparisonTitle = comparison === "detected" ? "Finding still detected" : comparison ? "Pattern not detected in the new sampled scope" : null;

  async function runCheck() {
    if (!kind || !reviewed || checking) return;
    setChecking(true);
    setCheck(null);
    const started = performance.now();
    try {
      if (kind === "SHA-256" || kind === "AES-256-GCM") {
        const { checkClassicalAlgorithm } = await import("@/lib/classicalCryptoCheck");
        const outcome = await checkClassicalAlgorithm(kind);
        setCheck({ state: outcome.passed ? "passed" : "failed", description: outcome.description, durationMs: performance.now() - started });
        return;
      }
      const { runMlKemDemo, runMlDsaDemo } = await import("@/lib/pqcDemo");
      if (kind === "ML-KEM-512" || kind === "ML-KEM-768" || kind === "ML-KEM-1024") {
        const outcome = runMlKemDemo(kind === "ML-KEM-512" ? "512" : kind === "ML-KEM-768" ? "768" : "1024");
        setCheck({ state: outcome.sharedSecretMatches ? "passed" : "failed", description: `${kind}: shared secrets ${outcome.sharedSecretMatches ? "match" : "do not match"}; ciphertext ${outcome.ciphertextBytes} bytes.`, durationMs: performance.now() - started });
      } else {
        const outcome = runMlDsaDemo("ECDAT algorithm self-test", kind === "ML-DSA-44" ? "44" : kind === "ML-DSA-65" ? "65" : "87");
        setCheck({ state: outcome.signatureValid && outcome.tamperDetected ? "passed" : "failed", description: `${kind}: signature ${outcome.signatureValid ? "valid" : "invalid"}; altered message ${outcome.tamperDetected ? "rejected" : "not rejected"}; signature ${outcome.signatureBytes} bytes.`, durationMs: performance.now() - started });
      }
    } catch {
      setCheck({ state: "failed", description: "The browser algorithm check could not complete.", durationMs: performance.now() - started });
    } finally { setChecking(false); }
  }

  function exportReview() {
    const payload = { type: "ECDAT remediation review", generatedAt: new Date().toISOString(), scanKey: workspace.scanKey, demo: workspace.isDemo, repository: workspace.isDemo ? null : repository, finding, recommendation: recommendation ?? null, sessionReviewConfirmed: reviewed, browserAlgorithmCheck: check, rescan: result ? { scanKey: result.scan.scanKey, originalCommit, latestCommit, comparison, coverageIncomplete: coverage?.coverageIncomplete ?? true } : null, limitations: "Read-only static evidence and optional isolated browser self-test. No repository patch, integration test or remediation verification performed." };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `ecdat-review-${finding.findingKey.replace(/[^a-zA-Z0-9_-]/g, "-")}.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <div className="space-y-4 pb-12">
    <div className="ecdat-page-actions"><EcdatHeader eyebrow="Remediation" title="Remediation Lab" description="Evidence, migration plan, review, validation and rescan." /><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => navigate("/remediation-queue/" + encodeURIComponent(workspace.scanKey!))}><ArrowLeft /> Queue</Button><Button variant="outline" onClick={exportReview}><Download /> Export review</Button><Button variant={analystOpen ? "default" : "outline"} aria-pressed={analystOpen} onClick={() => setAnalystOpen(value => !value)}><Sparkles /> AI Analyst</Button></div></div>
    <div className="ecdat-warning"><ShieldAlert className="h-4 w-4 shrink-0" />{workspace.isDemo ? "Saved demonstration. You can review the illustrative findings and run supported browser algorithm checks, but there is no live repository to rescan." : "Read-only static analysis. ECDAT does not apply patches, execute repository code, run integration tests or certify remediation."}</div>
    <div className="ecdat-panel grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">{[["Finding", finding.algorithm + " · " + finding.cryptoRole], ["Asset", finding.assetName], ["Candidate", recommendation?.candidate ?? "Manual review"], ["Risk", finding.riskLevel]].map(([label, value]) => <div key={label} className="min-w-0"><p className="ecdat-label">{label}</p><p className="break-words text-sm font-medium">{value}</p></div>)}</div>
    <div className={`grid gap-4 lg:grid-cols-[180px_minmax(0,1fr)] ${analystOpen ? "2xl:grid-cols-[180px_minmax(0,1fr)_340px]" : "2xl:grid-cols-[180px_minmax(0,1fr)]"}`}>
    <nav className="ecdat-panel h-fit p-2 lg:sticky lg:top-3" aria-label="Remediation stages"><div className="ecdat-label p-2">Five-stage workflow</div><div className="flex gap-1 overflow-x-auto lg:flex-col">{labSections.map(([id,label,Icon], index) => <Button key={id} data-tour={id} data-tour-activate size="sm" variant={stage === id ? "default" : "ghost"} aria-current={stage === id ? "step" : undefined} className="shrink-0 justify-start gap-2 lg:w-full" onClick={() => goToSection(id)}><Icon className="h-4 w-4" />{index + 1}. {label}</Button>)}</div><div className="ecdat-label p-2 mt-2">Review: {reviewed ? "Confirmed" : "Pending"}</div></nav>
    <main className="min-w-0 space-y-4">
    <section hidden={stage !== "lab-evidence"} id="lab-evidence" className="ecdat-panel scroll-mt-4"><div className="ecdat-panel-heading"><h2>1. Observed evidence</h2><span className="ecdat-risk" data-risk={finding.riskLevel.toLowerCase()}>{finding.riskLevel}</span></div><div className="grid gap-3 p-4 sm:grid-cols-2">{[["Asset",finding.assetName],["Algorithm",finding.algorithm],["Role",finding.cryptoRole],["Location",finding.sourceLocation],["Confidence",finding.confidence + "%"],["Evidence",finding.evidence],["Provenance",finding.provenance]].map(([label,value]) => <div key={label} className="min-w-0"><p className="ecdat-label">{label}</p><p className="break-words text-sm">{value}</p></div>)}</div><div className="p-4 pt-0"><Button variant="outline" onClick={() => goToSection("lab-plan")}>Review migration plan <ArrowRight /></Button></div></section>
    <section hidden={stage !== "lab-plan"} id="lab-plan" className="ecdat-panel scroll-mt-4"><div className="ecdat-panel-heading"><h2>2. Proposed migration</h2></div><div className="space-y-3 p-4">{recommendation ? <><h3 className="font-semibold">{finding.algorithm} → {recommendation.candidate}</h3><p>{recommendation.migrationNotes}</p><p className="ecdat-label">Compatibility: {recommendation.compatibility}</p><p className="ecdat-label">{recommendation.indicativeEffort} · {recommendation.indicativeLatency}</p></> : <p>No generated recommendation exists for this finding. Review it manually.</p>}<Button variant="outline" onClick={() => goToSection("lab-review")}>Continue to review <ArrowRight /></Button></div></section>
    <section hidden={stage !== "lab-review"} id="lab-review" className="ecdat-panel scroll-mt-4"><div className="ecdat-panel-heading"><h2>3. Review and approve</h2></div><div className="space-y-3 p-4"><p className="text-sm">Check whether the recommendation is suitable for your application. Confirm dependencies, protocol compatibility, key lifecycle and your independent test plan before applying any change.</p><label className="flex gap-2 items-start cursor-pointer"><input className="mt-1" type="checkbox" checked={reviewed} onChange={e => setReviewed(e.target.checked)} /><span>I have reviewed the evidence and understand that source changes and integration tests must be performed independently. <span className="ecdat-label">(Current review session only)</span></span></label><Button disabled={!reviewed} variant="outline" onClick={() => goToSection("lab-validation")}>Continue to validation <ArrowRight /></Button></div></section>
    <section hidden={stage !== "lab-validation"} id="lab-validation" className="ecdat-panel scroll-mt-4"><div className="ecdat-panel-heading flex-wrap"><h2>4. Algorithm validation</h2><Button disabled={!reviewed || !kind || checking} onClick={() => void runCheck()}><FlaskConical />{checking ? "Running check…" : "Run browser algorithm check"}</Button></div><div className="space-y-3 p-4"><p className="text-sm">Runs a real isolated cryptographic operation using test data and temporary keys where applicable. This checks the browser library only, not the repository's code, deployed configuration, hybrid protocol or integration.</p>{options.length > 0 && <div className="space-y-2"><p className="ecdat-label">Available isolated checks</p><div className="flex flex-wrap gap-2">{options.map(option => <Button key={option} size="sm" variant={kind === option ? "default" : "outline"} disabled={checking} aria-pressed={kind === option} onClick={() => { setSelectedCheck(option); setCheck(null); }}>{option}</Button>)}</div></div>}{!kind ? <p className="ecdat-warning">This recommendation requires configuration or application-level testing. No isolated algorithm check can establish that result.</p> : !reviewed ? <p className="ecdat-label">Confirm the review in step 3 to enable this check.</p> : null}{check && <div role="status" className="rounded-md border p-3"><p className="font-semibold flex gap-2 items-center">{check.state === "passed" ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <ShieldAlert className="h-4 w-4 text-amber-500" />}{check.state === "passed" ? "Isolated algorithm check passed" : "Algorithm check did not pass"}</p><p className="text-sm mt-2">{check.description}</p><p className="ecdat-label">Elapsed: {Math.round(check.durationMs)} ms, including module loading if required.</p></div>}<Button variant="outline" disabled={!reviewed} onClick={() => goToSection("lab-rescan")}>Continue to repository comparison <ArrowRight /></Button></div></section>
    <section hidden={stage !== "lab-rescan"} id="lab-rescan" className="ecdat-panel scroll-mt-4"><div className="ecdat-panel-heading flex-wrap"><h2>5. Rescan and compare</h2><Button disabled={!reviewed || !canRescan || rescan.isPending} onClick={() => repository && rescan.mutate({ repositoryUrl: repository })}><RefreshCw className={rescan.isPending ? "animate-spin" : ""} />{rescan.isPending ? "Scanning repository…" : "Run new assessment"}</Button></div><div className="space-y-3 p-4"><p className="ecdat-label">A new scan is saved separately. It does not change the original finding or mark it resolved.</p>{workspace.isDemo ? <div className="space-y-2"><p>This demo has no live source. Start a real public GitHub repository assessment to use comparison.</p><Button variant="outline" onClick={() => navigate("/")}>Open Command Center <ArrowRight /></Button></div> : !repository ? <p className="ecdat-warning">The saved assessment has no repository URL.</p> : !reviewed ? <p className="ecdat-label">Confirm the review in step 3 to enable rescanning.</p> : <p className="break-all text-sm">Repository: {repository}</p>}{rescan.isError && <p role="alert" className="ecdat-warning">The new assessment failed. The original remains unchanged. Retry when the service is available.</p>}{rescan.data?.status === "unavailable" && <p role="alert" className="ecdat-warning">{rescan.data.message}</p>}{result && <div className="space-y-2"><h3 className="font-semibold">{comparisonTitle}</h3><p>{comparison === "detected" ? "The same finding key was reported again." : "Absence of a match is not proof of resolution. Files may have moved or been excluded; independent verification is required."}</p><div className="grid gap-3 sm:grid-cols-2 rounded-md border p-3 text-xs"><div><p className="ecdat-label">Original commit</p><p className="break-all font-mono">{originalCommit ?? "Not recorded"}</p></div><div><p className="ecdat-label">Rescan commit</p><p className="break-all font-mono">{latestCommit ?? "Not recorded"}</p></div></div>{sameRevision && <p className="ecdat-warning">Same Git commit: the rescan inspected the same revision. Make and commit the corrective change in your own repository before rescanning. The algorithm check does not modify source code.</p>}<p className="ecdat-label">{coverage?.coverageIncomplete ? "New assessment coverage is incomplete." : "New assessment covers supported, bounded static-analysis scope only."}</p><Button variant="outline" onClick={() => { try { localStorage.setItem("ecdat-last-scan", result.scan.scanKey); } catch {} navigate(`/inventory?scan=${encodeURIComponent(result.scan.scanKey)}`); }}>Open saved rescan <ArrowRight /></Button></div>}</div></section>
    <div className="ecdat-panel flex flex-wrap items-center justify-between gap-2 p-3"><Button variant="outline" disabled={stage === "lab-evidence"} onClick={() => setStage(labSections[Math.max(0, labSections.findIndex(([id]) => id === stage) - 1)]![0])}><ArrowLeft /> Previous</Button><span className="ecdat-label">Stage {labSections.findIndex(([id]) => id === stage) + 1} of 5</span><Button variant="outline" disabled={stage === "lab-rescan" || stage === "lab-review" && !reviewed} onClick={() => setStage(labSections[Math.min(4, labSections.findIndex(([id]) => id === stage) + 1)]![0])}>Next <ArrowRight /></Button></div>
    <section className="ecdat-panel"><div className="ecdat-panel-heading"><h2 className="flex items-center gap-2"><ListChecks className="h-4 w-4" /> Review status</h2></div><div className="grid gap-3 p-4 sm:grid-cols-3"><div><p className="ecdat-label">Evidence review</p><p>{reviewed ? "Confirmed this session" : "Pending"}</p></div><div><p className="ecdat-label">Algorithm check</p><p>{check ? check.state === "passed" ? "Passed (isolated)" : "Did not pass" : checking ? "Running" : kind ? "Not run" : "Manual validation"}</p></div><div><p className="ecdat-label">Source comparison</p><p>{comparisonTitle ?? (rescan.isPending ? "Scanning…" : workspace.isDemo ? "Demo only" : "Not run")}</p></div></div></section>
    </main>
    {analystOpen && <aside className="ecdat-panel min-w-0 h-fit lg:col-start-2 2xl:col-start-3" aria-label="Lab AI assistant"><Suspense fallback={<p className="p-4 ecdat-label">Loading AI Analyst…</p>}><CopilotPanel scanKey={workspace.scanKey!} findingKey={finding.findingKey} /></Suspense></aside>}
    </div>
  </div>;
}
