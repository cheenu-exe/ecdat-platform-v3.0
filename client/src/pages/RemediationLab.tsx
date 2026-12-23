import { lazy, Suspense, useState } from "react";
import { Link, useRoute } from "wouter";
import { ArrowRight, CheckCircle2, Download, FlaskConical, ShieldAlert, Sparkles, FileSearch, GitBranch, GitPullRequest, ScanLine, ShieldCheck, Loader2, ClipboardCheck } from "lucide-react";
import { EcdatHeader } from "@/components/EcdatHeader";
import { WorkspaceState } from "@/components/WorkspaceState";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useActiveEcdatScan } from "@/hooks/useActiveEcdatScan";
import { trpc } from "@/lib/trpc";
import { labStages, nextLabStage, type LabStage } from "@shared/remediationEngine";
const CopilotPanel = lazy(() => import("@/components/CopilotPanel").then(m => ({default:m.CopilotPanel})));
const sections = [
 ["select","Select finding",FileSearch],
 ["clone","Clone & analyze",GitBranch],
 ["plan","Approve strategy",ClipboardCheck],
 ["recommend","Recommend",Sparkles],
 ["patch","Apply patch",GitPullRequest],
 ["build","Build & test",FlaskConical],
 ["rescan","Rescan",ScanLine],
 ["verify","Compare & verify",ShieldCheck]
] as const;
export default function RemediationLab() {
  const [, route] = useRoute("/remediation-lab/:scanId/:findingId");
  const workspace = useActiveEcdatScan();
  const finding = workspace.findings.find(f => f.findingKey === route?.findingId);
  if (workspace.hasError) return <div><WorkspaceState state="error" title="Assessment unavailable" description="Unable to retrieve this saved assessment. It may have been removed or the service may be temporarily unavailable." onRetry={() => void workspace.retry()} /><div className="flex justify-center"><Link href="/remediation-queue">Return to remediation queue</Link></div></div>;
  if (workspace.isLoading) return <WorkspaceState state="loading" title="Loading finding" description="Retrieving the selected evidence." />;
  if (!route || !workspace.usingSavedScan || !finding || workspace.scanKey !== route.scanId) return <div><WorkspaceState state="empty" title="Finding unavailable" description="Select a finding belonging to an available saved assessment." /><div className="flex justify-center"><Link href="/remediation-queue">Choose a finding in the queue</Link></div></div>;
  return <RemediationReview key={route.scanId + ":" + route.findingId} workspace={workspace} finding={finding} />;
}

function RemediationReview({workspace,finding}:{workspace:ReturnType<typeof useActiveEcdatScan>;finding:ReturnType<typeof useActiveEcdatScan>["findings"][number]}) {
  const ref={scanKey:workspace.scanKey!,findingKey:finding.findingKey};
  const status=trpc.lab.status.useQuery();
  const utils=trpc.useUtils();
  const current=trpc.lab.current.useQuery(ref,{enabled:status.data?.enabled===true,refetchInterval:q=>q.state.data?.busy?2500:false});
  const [consent,setConsent]=useState(false);
  const [approve,setApprove]=useState(false);
  const [approvePlan,setApprovePlan]=useState(false);
  const [allowAI,setAllowAI]=useState(false);
  const planner=workspace.detail.data?.migrationPlan.find(p=>p.findingKey===finding.findingKey);
  const plannerReady=planner?.status==="In Progress";
  const markPlanned=trpc.ecdat.updateMigrationPlan.useMutation({onSuccess:(plan)=>{utils.ecdat.detail.setData({scanKey:ref.scanKey},old=>old?{...old,migrationPlan:plan}:old);}});
  const [view,setView]=useState<LabStage|null>(null);
  const [analyst,setAnalyst]=useState(false);
  const start=trpc.lab.start.useMutation({onSuccess:job=>{utils.lab.current.setData(ref,job);setView(null);}});
  const advance=trpc.lab.advance.useMutation({onSuccess:job=>{utils.lab.current.setData(ref,job);setView(null);setApprove(false);setApprovePlan(false);}});
  const job=current.data;
  const state=job?.state;
  const planTarget=state?.strategy?.target??workspace.recommendations.find(r=>r.findingKey===finding.findingKey)?.candidate;
  const done=labStages.indexOf(state?.stage??"select");
  const next=state?nextLabStage(state.stage):undefined;
  const active=view??next??state?.stage??"select";
  const busy=Boolean(start.isPending||advance.isPending||job?.busy||markPlanned.isPending);
  const supported=!workspace.isDemo&&finding.quantumVulnerable&&finding.assetType==="Source file";
  const code=(text:string)=> <pre className="max-h-[440px] overflow-auto whitespace-pre-wrap break-all rounded-md border bg-black/20 p-3 text-xs font-mono">{text}</pre>;
  const summary=(label:string,value:string|number)=><div className="min-w-0"><p className="ecdat-label">{label}</p><p className="break-words text-sm font-medium">{value}</p></div>;
  const exportJob=()=>{if(!state)return;const url=URL.createObjectURL(new Blob([JSON.stringify({...state,source:undefined},null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="ecdat-remediation-"+finding.findingKey+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  return <div className="space-y-4 pb-12">
    <div className="ecdat-page-actions"><EcdatHeader eyebrow="Remediation" title="Remediation Lab" description="Inspect, migrate, test and verify cryptographic changes in an isolated copy."/><div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link href={"/remediation-queue/"+ref.scanKey}>Back to queue</Link></Button><Button variant="outline" disabled={!state} onClick={exportJob}><Download/> Export evidence</Button><Button variant={analyst?"default":"outline"} onClick={()=>setAnalyst(!analyst)}><Sparkles/> AI Analyst</Button></div></div>
    <div className="ecdat-panel grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">{summary("Finding",finding.algorithm+" · "+finding.cryptoRole)}{summary("Source",finding.assetName)}{summary("Risk",finding.riskLevel)}{summary("Environment","Disposable sandbox")}</div>
    {!supported&&<p className="ecdat-warning"><ShieldAlert className="h-4 w-4"/> Select a quantum-vulnerable source finding from a real public repository scan. Demo and manifest-only findings cannot be patched by this lab.</p>}
    {status.isLoading?<p className="ecdat-label">Checking execution service…</p>:status.isError?<div className="ecdat-warning">Execution service check failed. <Button variant="outline" onClick={()=>void status.refetch()}>Retry</Button></div>:!status.data?.enabled?<p className="ecdat-warning">{status.data?.message}</p>:null}
    {current.isError&&<p className="ecdat-warning">Saved job could not be loaded. <Button variant="outline" onClick={()=>void current.refetch()}>Retry</Button></p>}
    <div className={`grid gap-4 lg:grid-cols-[210px_minmax(0,1fr)] ${analyst?"2xl:grid-cols-[210px_minmax(0,1fr)_340px]":""}`}>
      <nav className="ecdat-panel h-fit p-2 lg:sticky lg:top-3" aria-label="Remediation stages">
        <p className="ecdat-label p-2">Execution workflow</p>
        <div className="flex gap-1 overflow-auto lg:flex-col">{sections.map(([id,label,Icon],i)=><Button key={id} data-tour={"lab-"+id} data-tour-activate size="sm" variant={active===id?"default":"ghost"} className="justify-start gap-2 shrink-0" aria-current={active===id?"step":undefined} onClick={()=>setView(id)}><Icon className="h-4 w-4"/><span className="flex-1 text-left">{i+1}. {label}</span>{job&&i<=done&&<CheckCircle2 className="h-3.5 w-3.5 text-emerald-500"/>}</Button>)}</div>
        <p className="ecdat-label p-2">{job?done+1:0} / {labStages.length} completed</p>
      </nav>
      <main className="min-w-0 space-y-4">
        <section className="ecdat-panel">
          <div className="ecdat-panel-heading"><h2>{sections.find(s=>s[0]===active)?.[1]}</h2><span className="ecdat-label">{job&&labStages.indexOf(active)<=done?"Completed":active===next||active==="select"?"Ready":"Pending"}</span></div>
          <div className="space-y-4 p-4">
            {(active==="select"||active==="clone"||active==="plan")&&!plannerReady&&<div className="rounded-md border p-3 space-y-2"><p className="text-sm">The Migration Planner must have this finding marked In Progress.</p><Button variant="outline" disabled={busy||!supported} onClick={()=>markPlanned.mutate({...ref,clear:false,status:"In Progress"})}>Mark in progress</Button>{markPlanned.error&&<p className="ecdat-warning">{markPlanned.error.message}</p>}</div>}
            {active==="select"&&<><div className="grid gap-3 sm:grid-cols-2">{summary("Evidence",finding.evidence)}{summary("Location",finding.sourceLocation)}{summary("Repository",workspace.detail.data?.scan.repositoryUrl??"Not available")}{summary("Revision",workspace.detail.data?.assumptions.find(a=>a.assumptionKey==="repository-commit")?.value??"Not recorded")}</div>{!job&&<label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> I authorize isolated processing of this public project. No upstream changes are made. AI fallback requires separate permission.</label>}{!job&&<Button disabled={!supported||!consent||!plannerReady||!status.data?.enabled||current.isLoading||busy||current.isError} onClick={()=>start.mutate({...ref,consent:true})}>Create lab job <ArrowRight/></Button>}</>}
            {active==="clone"&&<><p className="text-sm">Fetch the exact inspected commit into a disposable sandbox, verify its identity, reproduce the finding, and capture the baseline. No project code is executed here.</p>{state&&<div className="grid gap-3 sm:grid-cols-2">{summary("Repository",state.repository)}{summary("Pinned revision",state.commit)}</div>}{state?.baseline&&<><div className="grid gap-3 sm:grid-cols-3">{summary("Pinned commit",state.commit)}{summary("Files inspected",state.baseline.files.length)}{summary("Detected findings",state.baseline.findings.length)}</div>{state.baseline.incomplete&&<p className="ecdat-warning">Baseline is incomplete; a definitive risk reduction cannot be established.</p>}{state.manifest&&<><p className="ecdat-label">Declared dependencies</p>{code(state.manifest)}</>}<p className="ecdat-label">Selected source</p>{code(state.source??"")}</>}</>}
            {active==="plan"&&<><p className="text-sm">PQC Guidance derives the migration candidate from the observed cryptographic role. The Migration Planner strategy must be reviewed before any source transformation is generated.</p>{planTarget&&<><div className="rounded-lg border border-white/10 bg-white/[0.025] p-3"><p className="ecdat-label">Recommended migration strategy</p><p className="mt-1 text-base font-semibold">{planTarget}</p><p className="mt-2 text-sm text-slate-400">{state?.strategy?.rationale??"Review the saved PQC Guidance candidate and compatibility requirements."}</p></div><p className="ecdat-label">Required validation gates</p><ul className="list-disc space-y-1 pl-5 text-sm">{(state?.strategy?.validationGates??["Confirm actual crypto role and protocol compatibility"]).map(gate=><li key={gate}>{gate}</li>)}</ul>{!state?.strategy?.approved&&<label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={approvePlan} onChange={e=>setApprovePlan(e.target.checked)}/> I approve this migration strategy as the basis for a remediation proposal. This does not authorize source changes.</label>}{state?.strategy?.approved&&<p className="text-sm text-emerald-300">Migration strategy approved. Source changes still require separate review.</p>}</>}</>}
            {active==="recommend"&&<><p className="text-sm">{state?.patchSource==="deterministic"?"A supported deterministic rule generated this change.":state?.patchSource==="ai-fallback"?"No deterministic rule matched; AI generated a fallback proposal for review.":"The deterministic rules run first. AI is only used if no suitable rule matches and you explicitly authorize fallback."} Review compatibility and caveats before approval.</p>{!state?.patch&&status.data?.aiAvailable&&<label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={allowAI} onChange={e=>setAllowAI(e.target.checked)}/> Allow Gemini fallback only if no rule matches; selected public source and dependency metadata may be sent to Gemini.</label>}{!state?.patch&&!status.data?.aiAvailable&&<p className="ecdat-label">Gemini is not configured. Deterministic proposals can still run.</p>}{state?.patch&&<><Badge variant="outline" className="border-white/15">{state.patchSource==="deterministic"?"Deterministic rule":"AI fallback proposal"}</Badge><p>{state.patch.rationale}</p><p className="ecdat-warning">{state.patch.caveats||"Review application and protocol compatibility independently."}</p><p className="ecdat-label">Original fragment</p>{code(state.patch.before)}<p className="ecdat-label">Proposed replacement</p>{code(state.patch.after)}</>}</>}
            {active==="patch"&&<><p className="text-sm">Apply only the reviewed source change to a clean copy of the pinned revision. The original repository is never changed.</p>{state?.patch&&<><p className="ecdat-label">Replacement: {state.patch.path}</p>{code(state.patch.before)}{code(state.patch.after)}{!state.diff&&<label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={approve} onChange={e=>setApprove(e.target.checked)}/> I reviewed and approve this exact patch for isolated execution.</label>}</>}{state?.diff&&<><p className="ecdat-label">Actual Git diff</p>{code(state.diff)}</>}</>}
            {active==="build"&&<><p className="text-sm">Run the project's actual build and tests in the patched copy. Network access is blocked during execution; unsupported projects remain unverified.</p>{state?.commands.map((c,i)=><div className="space-y-2 rounded-md border p-3" key={i}><div className="flex flex-wrap justify-between gap-2"><strong>{c.label}</strong><span className={c.exitCode===0?"text-emerald-500":"text-amber-500"}>{c.exitCode===null?"Not completed":c.exitCode===0?"Exit 0":"Exit "+c.exitCode} · {c.milliseconds} ms</span></div>{code(c.output)}</div>)}</>}
            {active==="rescan"&&<><p className="text-sm">Recreate the approved patched copy and run the same ECDAT detection engine against the same baseline file scope.</p>{state?.after&&<><div className="grid gap-3 sm:grid-cols-2">{summary("Files inspected",state.after.files.length)}{summary("Detected findings",state.after.findings.length)}</div>{state.after.findings.map(f=><p key={f.findingKey} className="text-sm border-b py-2">{f.algorithm} · {f.path} · {f.risk}</p>)}{!state.after.findings.length&&<p>No findings detected in the inspected scope.</p>}</>}</>}
            {active==="verify"&&<><p className="text-sm">Compare matching findings and actual validation outcomes. A missing detection is not a security certification.</p>{state?.comparison&&<><div className="grid gap-3 sm:grid-cols-3">{summary("Verdict",state.comparison.verdict)}{summary("Quantum findings before",state.baseline?.findings.filter(f=>f.quantumVulnerable).length??0)}{summary("Quantum findings after",state.after?.findings.filter(f=>f.quantumVulnerable).length??0)}</div><p>Selected finding: {state.comparison.targetRemoved?"No longer detected":"Still detected or not reproduced"}</p><p>Build: {state.buildOk===true?"Exit 0":state.buildOk===false?"Failed":"Unverified"} · Tests: {state.testsOk===true?"Exit 0":state.testsOk===false?"Failed":"Unverified"} · Dependencies: {state.dependencyOk===true?"Exit 0":state.dependencyOk===false?"Failed":"Unverified"}</p>{(["removed","remaining","added"] as const).map(key=><div key={key}><p className="ecdat-label">{key} ({state.comparison![key].length})</p>{state.comparison![key].map(f=><p key={f.findingKey} className="border-b py-2 text-sm">{f.algorithm} · {f.path} · {f.risk}</p>)}</div>)}</>}</>}
            {job&&active===next&&<Button disabled={busy||status.data?.enabled!==true||(active==="patch"&&!approve)||(active==="plan"&&(!approvePlan||!planTarget))||((active==="clone"||active==="plan")&&!plannerReady)} onClick={()=>advance.mutate({jobId:job.id,stage:active,approve:active==="patch"?approve:active==="plan"?approvePlan:undefined,allowAI:active==="recommend"?allowAI:undefined,strategyTarget:active==="plan"?planTarget:undefined})}>{busy?<><Loader2 className="animate-spin"/> Running…</>:<>{state?.error?"Retry":"Run"} {sections.find(s=>s[0]===active)?.[1]} <ArrowRight/></>}</Button>}
            {job&&labStages.indexOf(active)>done+1&&<p className="ecdat-label">Complete the preceding stage first.</p>}
            {(state?.error||start.error||advance.error)&&<div role="alert" className="ecdat-warning flex-col items-start gap-1">{!start.error&&!advance.error&&state?.errorStep&&<strong>{state.errorStep}</strong>}<span>{advance.error?.message||start.error?.message||state?.error}</span></div>}
          </div>
        </section>
      </main>
      {analyst&&<aside className="ecdat-panel min-w-0 h-fit"><Suspense fallback={<p className="p-4">Loading analyst…</p>}><CopilotPanel scanKey={ref.scanKey} findingKey={ref.findingKey}/></Suspense></aside>}
    </div>
  </div>;
}
