import { reviewReason, configurationReview } from "@shared/labEligibility";
import { downloadText } from "@/lib/ecdatUi";
import { LabVerificationEvidence } from "@/components/LabVerificationEvidence";
import { ApprovalCheckbox } from "@/components/ApprovalCheckbox";
import { DetailDisclosure } from "@/components/DetailDisclosure";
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
  const revision=workspace.detail.data?.assumptions.find(a=>a.assumptionKey==="repository-commit")?.value;
  const reason=reviewReason(workspace.isDemo,finding,revision);
  const config=configurationReview(workspace.isDemo,finding,revision);
  const status=trpc.lab.status.useQuery(undefined,{enabled:!reason||config});
  const generation=trpc.lab.checkGeneration.useMutation();
  const utils=trpc.useUtils();
  const current=trpc.lab.current.useQuery(ref,{enabled:(!reason||config) && status.data?.enabled===true,refetchInterval:q=>q.state.data?.busy?2500:false});
  const [consent,setConsent]=useState(false);
  const [approve,setApprove]=useState(false);
  const [approvePlan,setApprovePlan]=useState(false);
  const [allowAI,setAllowAI]=useState(false);
  const [manualBefore,setManualBefore]=useState("");
  const [manualAfter,setManualAfter]=useState("");
  const [manualRationale,setManualRationale]=useState("");
  const [manualDesignNotes,setManualDesignNotes]=useState("");
  const planner=workspace.detail.data?.migrationPlan.find(p=>p.findingKey===finding.findingKey);
  const plannerReady=planner?.status==="In Progress";
  const markPlanned=trpc.ecdat.updateMigrationPlan.useMutation({onSuccess:(plan)=>{utils.ecdat.detail.setData({scanKey:ref.scanKey},old=>old?{...old,migrationPlan:plan}:old);}});
  const [view,setView]=useState<LabStage|null>(null);
  const [analyst,setAnalyst]=useState(false);
  const start=trpc.lab.start.useMutation({onSuccess:job=>{utils.lab.current.setData(ref,job);setView(null);}});
  const advance=trpc.lab.advance.useMutation({onSuccess:job=>{utils.lab.current.setData(ref,job);setView(null);setApprove(false);setApprovePlan(false);setAllowAI(false);}});
  const job=current.data;
  const state=job?.state;
  const planTarget=state?.strategy?.target??workspace.recommendations.find(r=>r.findingKey===finding.findingKey)?.candidate;
  const done=labStages.indexOf(state?.stage??"select");
  const next=state?nextLabStage(state.stage):undefined;
  const ruleAvailable=job?.deterministicAvailable===true;
  const compilerBlocked=state?.migrationTasks?.some(task=>task.blocking&&task.status==="blocked")===true;
  const aiSelected=!ruleAvailable && !compilerBlocked && allowAI && status.data?.aiAvailable===true;
  const goKey=state?.targetPath.endsWith(".go") && finding.algorithm.toLowerCase().includes("ecdsa")
    ? state.source?.match(/^func [A-Za-z0-9_]+\([^\n]*\)\s*\(\*ecdsa\.PrivateKey,\s*error\)\s*\{\s*return ecdsa\.GenerateKey\([^\n]+\)\s*\}/gm) : undefined;
  const selectedGoKey=goKey?.length===1?goKey[0]:undefined;
  const manualValid=Boolean(manualBefore.trim() && manualAfter.trim() && manualRationale.trim() && (!compilerBlocked || manualDesignNotes.trim().length>=80) && manualBefore!==manualAfter && state?.source?.includes(manualBefore) && state.source.indexOf(manualBefore)===state.source.lastIndexOf(manualBefore));
  const manualNeeded=next==="recommend" && !ruleAvailable && (compilerBlocked || !aiSelected);
  const oldProposalError=next==="recommend" && (state?.errorStep==="No deterministic match" || state?.errorStep==="AI unavailable" || state?.error?.includes("Gemini") || state?.error?.includes("No valid single-file proposal was generated."));
  const active=view??next??state?.stage??"select";
  const busy=Boolean(start.isPending||advance.isPending||job?.busy||markPlanned.isPending);
  const supported=!reason||config;
  const [showConsent,setShowConsent]=useState(false);
  const createControls=!job && supported && <div className="space-y-3">
    <ApprovalCheckbox title="Authorize isolated processing" detail="The job is saved first. Running the sandbox requires In Progress status. No upstream writes." checked={consent} onChange={setConsent} disabled={busy}/>
    {status.isLoading || current.isLoading ? <p role="status">Checking saved jobs…</p> :
      status.isError || current.isError ? <Button onClick={()=>void (status.isError?status.refetch():current.refetch())}>Retry job check</Button> :
      !status.data?.enabled ? <p role="alert">{status.data?.message || "Lab service unavailable"}</p> :
      <Button disabled={busy} onClick={()=>{if(!consent){setShowConsent(true);return;}start.mutate({...ref,consent:true});}}>{start.isPending?"Saving job…":"Create lab job"} <ArrowRight/></Button>}
    {showConsent&&!consent&&<p role="alert">Select Authorize isolated processing before creating the job.</p>}
  </div>;
  const code=(text:string)=> <pre className="max-h-[440px] overflow-auto whitespace-pre-wrap break-all rounded-md border bg-black/20 p-3 text-xs font-mono">{text}</pre>;
  const summary=(label:string,value:string|number)=><div className="min-w-0"><p className="ecdat-label">{label}</p><p className="break-words text-sm font-medium">{value}</p></div>;
  if(reason) {
    const statusLabel=markPlanned.data?.find(p=>p.findingKey===finding.findingKey)?.status ?? planner?.status ?? "Discovered";
    const plan=workspace.detail.data?.migrationStrategies.find(p=>p.findingKey===finding.findingKey);
    const report={...ref,origin:workspace.isDemo?"demo":"repository",repository:workspace.detail.data?.scan.repositoryUrl,revision,finding,plan,status:statusLabel,jobId:job?.id,verifiedBlob:state?.verifiedBlob,execution:state?.verifiedBlob?"Pinned file verified only":"Not run",reason};
    return <div className="space-y-4 pb-12">
      <div className="ecdat-page-actions"><EcdatHeader eyebrow="Remediation" title={config?"Configuration lab":"Finding review"} description={finding.algorithm}/>
        <Button asChild variant="outline"><Link href={"/remediation-queue/"+ref.scanKey}>Back to queue</Link></Button>
        <Button variant="outline" onClick={()=>downloadText("ecdat-review-"+finding.findingKey+".json",JSON.stringify(report,null,2),"application/json")}><Download/>Export evidence</Button></div>
      <section className="ecdat-panel grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
        {summary("Source",finding.assetName)}{summary("Risk",finding.riskLevel)}{summary("Assessment",workspace.isDemo?"Demonstration":"Repository scan")}{summary("Planner",statusLabel)}
      </section>
      <section className="ecdat-panel space-y-4 p-5">
        {config && <div className="space-y-3">
          <h2 className="font-semibold">{job?"Saved configuration job":"Create a configuration review job"}</h2>
          {createControls}
          {job && <p className="break-all text-sm">Job {job.id}</p>}
          {job && !plannerReady && <p role="status">Mark this finding in progress to run the isolated file check.</p>}
          {job && plannerReady && !state?.verifiedBlob && <Button disabled={busy} onClick={()=>advance.mutate({jobId:job.id,stage:"clone"})}>{busy?"Checking…":"Verify pinned configuration"}</Button>}
          {state?.verifiedBlob && <p className="break-all" role="status">File identity verified · {state.verifiedBlob}. Configuration review remains open.</p>}
          {(start.error||advance.error||state?.error)&&<p role="alert">{start.error?.message||advance.error?.message||state?.error}</p>}
        </div>}
        <h2 className="font-semibold">Manual review required</h2>
        <p className="text-sm">{reason}</p>
        {summary("Location",finding.sourceLocation)}
        <DetailDisclosure label="Source evidence">{finding.evidence}</DetailDisclosure>
        {!workspace.isDemo && <><p className="text-sm">Planner updates track work only. They do not modify the repository or verify a fix.</p>
          {statusLabel!=="In Progress" && !/complete|verified/i.test(statusLabel) && <Button disabled={markPlanned.isPending} onClick={()=>markPlanned.mutate({...ref,clear:false,status:"In Progress"})}>Mark in progress</Button>}
          {markPlanned.error && <p role="alert">{markPlanned.error.message}</p>}</>}
        <Button asChild variant="outline"><Link href="/history">Scan history</Link></Button>
      </section>
    </div>;
  }
  const exportJob=()=>{if(!state)return;const url=URL.createObjectURL(new Blob([JSON.stringify({...state,source:undefined},null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="ecdat-remediation-"+finding.findingKey+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  return <div className="space-y-4 pb-12">
    <div className="ecdat-page-actions"><EcdatHeader eyebrow="Remediation" title="Remediation Lab" description="Isolated cryptographic migration and verification."/><div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link href={"/remediation-queue/"+ref.scanKey}>Back to queue</Link></Button><Button variant="outline" disabled={!state} onClick={exportJob}><Download/> Export evidence</Button><Button variant={analyst?"default":"outline"} disabled={!status.data?.aiAvailable} title={!status.data?.aiAvailable?"Optional AI Analyst unavailable; the lab does not require it":undefined} onClick={()=>setAnalyst(!analyst)}><Sparkles/> AI Analyst</Button></div></div>
    <div className="ecdat-panel grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">{summary("Finding",finding.algorithm+" · "+finding.cryptoRole)}{summary("Source",finding.assetName)}{summary("Risk",finding.riskLevel)}{summary("Environment","Disposable sandbox")}</div>
    {status.isLoading?<p className="ecdat-label">Checking execution service…</p>:status.isError?<div className="ecdat-warning">Execution service check failed. <Button variant="outline" onClick={()=>void status.refetch()}>Retry</Button></div>:!status.data?.enabled?<p className="ecdat-warning">{status.data?.message}</p>:null}
    {current.isError&&<p className="ecdat-warning">Saved job could not be loaded. <Button variant="outline" onClick={()=>void current.refetch()}>Retry</Button></p>}
    <div className={`grid gap-4 lg:grid-cols-[210px_minmax(0,1fr)] ${analyst?"2xl:grid-cols-[210px_minmax(0,1fr)_340px]":""}`}>
      <nav className="ecdat-panel h-fit p-2 lg:sticky lg:top-3" aria-label="Remediation stages">
        <p className="ecdat-label p-2">Execution workflow</p>
        <div className="flex gap-1 overflow-auto lg:flex-col">{sections.map(([id,label,Icon],i)=><Button key={id} data-tour={"lab-"+id} data-tour-activate size="sm" variant={active===id?"default":"ghost"} className="justify-start gap-2 shrink-0" aria-current={active===id?"step":undefined} onClick={()=>setView(id)}><Icon className="h-4 w-4"/><span className="flex-1 text-left">{i+1}. {label}</span>{job&&i<=done&&<CheckCircle2 className="h-3.5 w-3.5 text-emerald-500"/>}</Button>)}</div>
        <p className="ecdat-label p-2">{job?done+1:0} / {labStages.length} completed</p>
        {job && <div className="space-y-2 p-2 text-xs text-muted-foreground">
          <p>Updated {new Date(job.updatedAt).toLocaleString()}</p>
          {job.interrupted && <p role="alert">The previous action timed out. Review the last saved step before retrying.</p>}
          {!!state?.activity?.length && <details><summary className="cursor-pointer">Activity history</summary>
            <ol>{state.activity.map((event,i)=><li className="py-1" key={i}>{new Date(event.at).toLocaleString()} · {event.stage} {event.result}{event.approval && " · "+event.approval+" approved"}</li>)}</ol>
          </details>}
        </div>}
      </nav>
      <main className="min-w-0 space-y-4">
        <section className="ecdat-panel">
          <div className="ecdat-panel-heading"><h2>{sections.find(s=>s[0]===active)?.[1]}</h2><span className="ecdat-label">{job&&labStages.indexOf(active)<=done?"Completed":active===next||active==="select"?"Ready":"Pending"}</span></div>
          <div className="space-y-4 p-4">
            {(active==="select"||active===next)&&!plannerReady&&<div className="rounded-md border p-3 space-y-2"><p className="text-sm">You can save a job now. Mark it in progress before running the sandbox.</p><Button variant="outline" disabled={busy||!supported} onClick={()=>markPlanned.mutate({...ref,clear:false,status:"In Progress"})}>Mark in progress</Button>{markPlanned.error&&<p className="ecdat-warning">{markPlanned.error.message}</p>}</div>}
            {active==="select"&&<><div className="grid gap-3 sm:grid-cols-2">{<DetailDisclosure label="Source evidence">{finding.evidence}</DetailDisclosure>}{summary("Location",finding.sourceLocation)}{summary("Repository",workspace.detail.data?.scan.repositoryUrl??"Not available")}{summary("Revision",workspace.detail.data?.assumptions.find(a=>a.assumptionKey==="repository-commit")?.value??"Not recorded")}</div>{createControls}</>}
            {active==="clone"&&<><p className="text-sm">Fetch pinned commit → verify identity → capture baseline. No project execution.</p>{state&&<div className="grid gap-3 sm:grid-cols-2">{summary("Repository",state.repository)}{summary("Pinned revision",state.commit)}</div>}{state?.baseline&&<><div className="grid gap-3 sm:grid-cols-3">{summary("Pinned commit",state.commit)}{summary("Files inspected",state.baseline.files.length)}{summary("Detected findings",state.baseline.findings.length)}</div>{state.baseline.incomplete&&<p className="ecdat-warning">Baseline is incomplete; a definitive risk reduction cannot be established.</p>}{state.manifest&&<><p className="ecdat-label">Declared dependencies</p>{code(state.manifest)}</>}<p className="ecdat-label">Selected source</p>{code(state.source??"")}</>}</>}
            {active==="plan"&&<><p className="text-sm">Review the planner strategy before generating a patch.</p>{planTarget&&<><div className="rounded-lg border border-white/10 bg-white/[0.025] p-3"><p className="ecdat-label">Recommended migration strategy</p><p className="mt-1 text-base font-semibold">{planTarget}</p><DetailDisclosure label="Strategy rationale">{state?.strategy?.rationale??"Review the saved PQC Guidance candidate and compatibility requirements."}</DetailDisclosure></div><p className="ecdat-label">Required validation gates</p><ul className="list-disc space-y-1 pl-5 text-sm">{(state?.strategy?.validationGates??["Confirm actual crypto role and protocol compatibility"]).map(gate=><li key={gate}>{gate}</li>)}</ul>{!state?.strategy?.approved&&<ApprovalCheckbox title="Approve this migration strategy" detail="Authorizes a proposal only, not source changes." checked={approvePlan} onChange={setApprovePlan} disabled={busy}/>}{state?.strategy?.approved&&<p className="text-sm text-emerald-300">Strategy approved · separate patch approval required.</p>}</>}</>}
            {active==="recommend"&&<>
              {state?.patch ? <>
                <Badge variant="outline">{state.patchSource==="deterministic"?"Deterministic rule":state.patchSource==="manual"?"Manual proposal":"AI fallback proposal"}</Badge>
                <DetailDisclosure label="Patch rationale">{state.patch.rationale}</DetailDisclosure>
                <p className="ecdat-warning">{state.patch.caveats||"Review application and protocol compatibility independently."}</p>
                <div className="grid gap-3 xl:grid-cols-2"><div><p className="ecdat-label mb-2">Original fragment</p>{code(state.patch.before)}</div><div><p className="ecdat-label mb-2">Proposed replacement</p>{code(state.patch.after)}</div></div>
              </> : next==="recommend" ? <>
                <div className="ecdat-proposal-status"><span className="ecdat-proposal-dot" data-match={ruleAvailable}/><div><strong>{ruleAvailable?"Deterministic rule matched":aiSelected?"AI proposal selected":"Review required"}</strong><p className="ecdat-label">{ruleAvailable?"Generate the migration candidate from the approved plan. No AI required.":"No automatic rule applies. Enter a reviewed replacement or opt in to AI assistance."}</p></div></div>
                {state?.migrationTasks?.length ? <section className="rounded-md border p-3 space-y-3" aria-label="Compiled migration tasks">
                  <div><h3 className="font-semibold">Compiled migration tasks</h3><p className="ecdat-label">Generated from the approved strategy and selected source. These checks are not proof of compatibility.</p></div>
                  <ol className="space-y-2">{state.migrationTasks.map(task=><li key={task.id} className="rounded-md bg-muted/30 p-2">
                    <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm">{task.title}</strong><Badge variant={task.status==="blocked"?"destructive":"outline"}>{task.status==="blocked"?"Blocked":task.status==="complete"?"Complete":"Required"}{task.blocking?" · blocks automatic patch":""}</Badge></div>
                    <p className="mt-1 text-sm text-muted-foreground">{task.detail}</p>
                  </li>)}</ol>
                </section> : null}
                {selectedGoKey && <div className="rounded-md border p-3 text-sm space-y-2">
                  <strong>Go key interface requires review</strong>
                  <p>This function returns *ecdsa.PrivateKey. A hybrid signer requires a compatible key provider, callers and TLS certificate support. A single key substitution cannot implement the approved migration.</p>
                  {state.source?.includes("big.NewInt(") && !state.source.includes('"math/big"') && <p className="text-amber-500">Baseline warning — this file references big.NewInt without importing math/big. Confirm the original build before migration.</p>}
                  <p>Verification needs an offline Go toolchain, available dependencies and passing tests for this package.</p>
                  {manualNeeded && !manualBefore && <Button variant="outline" disabled={busy} onClick={()=>setManualBefore(selectedGoKey)}>Load original function</Button>}
                </div>}
                {!ruleAvailable && status.data?.enabled && !status.data.aiAvailable && <p role="status" className="text-sm">Optional AI is off. An administrator can set OPENROUTER_API_KEY on the server. Manual review remains available.</p>}
                {!ruleAvailable && !compilerBlocked && status.data?.aiAvailable && <div className="space-y-2 text-sm">
                  <Button variant="outline" disabled={busy||generation.isPending} onClick={()=>generation.mutate()}>{generation.isPending?"Checking generation…":"Test OpenRouter generation"}</Button>
                  <p>Uses one small format check. No repository data is sent.</p>
                  {generation.error && <p role="alert">{generation.error.message}</p>}
                  {generation.data && <p role="status">Structured output verified at {new Date(generation.data.checkedAt).toLocaleTimeString()}. Proposal approval is separate.</p>}
                </div>}
                {!ruleAvailable && !compilerBlocked && status.data?.aiAvailable && <ApprovalCheckbox title="Use optional AI fallback" detail="Selected public source and dependency metadata may be sent to OpenRouter and its selected model provider." checked={aiSelected} onChange={setAllowAI} disabled={busy}/>}
                {manualNeeded && <div className="space-y-3">
                  <DetailDisclosure label="Approved migration strategy">{state?.strategy?.target}<p className="mt-2">{state?.strategy?.rationale}</p></DetailDisclosure>
                  <DetailDisclosure label="Pinned source">{code(state?.source??"")}</DetailDisclosure>
                  <div className="grid gap-3 xl:grid-cols-2">
                    <label className="grid gap-1 text-sm font-medium">Exact original fragment<textarea className="ecdat-patch-editor" value={manualBefore} onChange={e=>setManualBefore(e.target.value)} maxLength={12000} rows={8} disabled={busy} placeholder="Paste a unique existing fragment"/></label>
                    <label className="grid gap-1 text-sm font-medium">Replacement fragment<textarea className="ecdat-patch-editor" value={manualAfter} onChange={e=>setManualAfter(e.target.value)} maxLength={18000} rows={8} disabled={busy} placeholder="Write the reviewed replacement"/></label>
                  </div>
                  <label className="grid gap-1 text-sm font-medium">Why this change matches the strategy<textarea className="ecdat-patch-editor" value={manualRationale} onChange={e=>setManualRationale(e.target.value)} maxLength={2000} rows={2} disabled={busy} placeholder="Describe compatibility and migration intent"/></label>
                  {compilerBlocked && <label className="grid gap-1 text-sm font-medium">Protocol / implementation design notes (required)<textarea className="ecdat-patch-editor" value={manualDesignNotes} onChange={e=>setManualDesignNotes(e.target.value)} maxLength={1500} rows={5} disabled={busy} placeholder="Document both endpoints, algorithm negotiation, protocol/version changes, KDF/transcript handling, dependency/provider support, compatibility and rollback. At least 80 characters."/></label>}
                  <p className="ecdat-label">This creates a proposal only. Exact patch approval is required in the next stage.</p>
                </div>}
              </> : <p className="ecdat-label">Complete strategy approval first.</p>}
            </>}
            {active==="patch"&&<><p className="text-sm">Apply the approved patch to a clean isolated copy. The original is unchanged.</p>{state?.patch&&<><p className="ecdat-label">Replacement: {state.patch.path}</p>{code(state.patch.before)}{code(state.patch.after)}{!state.diff&&<ApprovalCheckbox title="Approve this exact reviewed patch" detail="Apply only in the isolated copy." checked={approve} onChange={setApprove} disabled={busy}/>}</>}{state?.diff&&<><p className="ecdat-label">Actual Git diff</p>{code(state.diff)}</>}</>}
            {active==="build"&&<><p className="text-sm">Run real builds and tests offline. Unsupported projects remain unverified.</p>{state?.commands.map((c,i)=><div className="space-y-2 rounded-md border p-3" key={i}><div className="flex flex-wrap justify-between gap-2"><strong>{c.label}</strong><span className={c.exitCode===0?"text-emerald-500":"text-amber-500"}>{c.exitCode===null?"Not completed":c.exitCode===0?"Exit 0":"Exit "+c.exitCode} · {c.milliseconds} ms</span></div>{code(c.output)}</div>)}</>}
            {active==="rescan"&&<><p className="text-sm">Rescan the patched copy using the baseline file scope.</p>{state?.after&&<><div className="grid gap-3 sm:grid-cols-2">{summary("Files inspected",state.after.files.length)}{summary("Detected findings",state.after.findings.length)}</div>{state.after.findings.map(f=><p key={f.findingKey} className="text-sm border-b py-2">{f.algorithm} · {f.path} · {f.risk}</p>)}{!state.after.findings.length&&<p>No findings detected in the inspected scope.</p>}</>}</>}
            {active==="verify"&&(state&&job?<LabVerificationEvidence state={state} jobId={job.id}/>:<p className="ecdat-label">Complete the preceding stages to generate verification evidence.</p>)}
            {job&&active===next&&<Button disabled={busy||status.data?.enabled!==true||(active==="recommend"&&manualNeeded&&!manualValid)||(active==="patch"&&!approve)||(active==="plan"&&(!approvePlan||!planTarget))||!plannerReady} onClick={()=>advance.mutate({jobId:job.id,stage:active,approve:active==="patch"?approve:active==="plan"?approvePlan:undefined,allowAI:active==="recommend"?aiSelected:undefined,manual:active==="recommend"&&manualNeeded?{before:manualBefore,after:manualAfter,rationale:manualRationale,designNotes:compilerBlocked?manualDesignNotes:undefined}:undefined,strategyTarget:active==="plan"?planTarget:undefined})}>{busy?<><Loader2 className="animate-spin"/> Running…</>:<>{active==="recommend"?(ruleAvailable?"Generate rule-based proposal":aiSelected?"Generate AI proposal":"Prepare manual proposal"):<>{state?.error?"Retry":"Run"} {sections.find(s=>s[0]===active)?.[1]}</>} <ArrowRight/></>}</Button>}
            {job&&labStages.indexOf(active)>done+1&&<p className="ecdat-label">Complete the preceding stage first.</p>}
            {((state?.error&&!oldProposalError)||start.error||advance.error)&&<div role="alert" className="ecdat-warning flex-col items-start gap-1">{!start.error&&!advance.error&&state?.errorStep&&<strong>Last attempt · {state.errorStep}</strong>}<span>{advance.error?.message||start.error?.message||state?.error}</span></div>}
          </div>
        </section>
      </main>
      {analyst&&<aside className="ecdat-panel min-w-0 h-fit"><Suspense fallback={<p className="p-4">Loading analyst…</p>}><CopilotPanel scanKey={ref.scanKey} findingKey={ref.findingKey}/></Suspense></aside>}
    </div>
  </div>;
}
