import { AlertTriangle, CheckCircle2, Clock3, ShieldCheck } from "lucide-react";
import type { LabRecord } from "@shared/remediationEngine";
import { buildVerificationEvidence } from "@/lib/labVerificationEvidence";
import { DetailDisclosure } from "@/components/DetailDisclosure";

export function LabVerificationEvidence({state,jobId}:{state:LabRecord;jobId:string}) {
  const model=buildVerificationEvidence(state);
  const {beforeQuantum,afterQuantum,difference,percent,comparable,verdict}=model;
  const max=Math.max(1,beforeQuantum??0,afterQuantum??0);
  const ready=beforeQuantum!==null&&afterQuantum!==null;
  const delta=difference===null?"Not comparable":difference===0?"No change":`${Math.abs(difference)} finding${Math.abs(difference)===1?"":"s"} ${difference>0?"fewer":"more"}${percent===null?"":` · ${percent.toFixed(1)}% ${difference>0?"decrease":"increase"}`}`;
  const Icon=verdict==="improved"?ShieldCheck:verdict==="pending"?Clock3:AlertTriangle;
  const title=verdict==="improved"?"Risk reduction supported in the isolated workspace":verdict==="unresolved"?"Selected remediation remains unresolved":verdict==="inconclusive"?"Verification is inconclusive":"Verification pending";
  return <section className="ecdat-verification" aria-label="Risk reduction evidence">
    <header><h3>Risk reduction evidence</h3><p className="ecdat-label">Actual baseline and isolated-workspace rescan · no simulated results</p></header>
    <div className="ecdat-verification-table-wrap">
      <table className="ecdat-verification-table">
        <thead><tr><th scope="col">Metric</th><th scope="col">Before</th><th scope="col">After</th></tr></thead>
        <tbody>{model.rows.map(row=><tr key={row.label}><th scope="row">{row.label}</th><td data-tone={row.before.tone}>{row.before.text}</td><td data-tone={row.after.tone}>{row.after.text}</td></tr>)}</tbody>
      </table>
    </div>
    {ready&&<div className="ecdat-verification-chart">
      <div className="ecdat-verification-chart-heading"><h4>Quantum finding comparison</h4><span className="ecdat-label">{delta}</span></div>
      <div className="ecdat-verification-bar-row"><span>Before</span><div className="ecdat-verification-track" role="img" aria-label={`Before: ${beforeQuantum} quantum-vulnerable findings`}><div className="ecdat-verification-fill" data-tone="before" style={{width:`${beforeQuantum/max*100}%`}}/></div><strong>{beforeQuantum}</strong></div>
      <div className="ecdat-verification-bar-row"><span>After</span><div className="ecdat-verification-track" role="img" aria-label={`After: ${afterQuantum} quantum-vulnerable findings`}><div className="ecdat-verification-fill" data-tone={model.verified?"after-good":!comparable||difference===null?"neutral":difference>0?"after-review":difference<0?"before":"neutral"} style={{width:`${afterQuantum/max*100}%`}}/></div><strong>{afterQuantum}</strong></div>
      {!comparable&&<p className="ecdat-label">Observed counts only; incomplete or different scan scope prevents a comparable reduction claim.</p>}
    </div>}
    <div className="ecdat-verification-verdict" data-verdict={verdict}>
      <Icon aria-hidden="true" className="h-5 w-5 shrink-0"/><div><strong>{title}</strong><p>{verdict==="improved"?"Equivalent scan scope and build, tests and dependency checks passed. This is not production certification.":verdict==="pending"?"Run Compare & verify to evaluate the saved evidence.":verdict==="inconclusive"?"A missing detection alone is not proof of remediation. Review scan coverage and unverified or failed checks.":"The comparison did not satisfy the risk-reduction conditions."}</p><p className="ecdat-verification-id" title={jobId}>Job {jobId} · Revision {state.commit.slice(0,12)}</p></div>
    </div>
    {state.comparison&&<div className="grid gap-2 md:grid-cols-3">{(["removed","remaining","added"] as const).map(key=><DetailDisclosure key={key} label={`${key[0]!.toUpperCase()+key.slice(1)} (${state.comparison![key].length})`}>{state.comparison![key].length? <ul className="space-y-2">{state.comparison![key].map(f=><li key={f.findingKey}><strong>{f.algorithm} · {f.risk}</strong><p>{f.path}</p></li>)}</ul>:<p>None in inspected scope.</p>}</DetailDisclosure>)}</div>}
    {state.commands.length>0&&<DetailDisclosure label={`Validation command logs (${state.commands.length})`}><div className="space-y-3">{state.commands.map((command,index)=><div key={index}><div className="flex flex-wrap items-center gap-2"><strong>{command.label}</strong>{command.exitCode===0?<CheckCircle2 className="h-4 w-4 text-emerald-500"/>:null}<span>{command.exitCode===null?"Not completed":command.exitCode===0?"Exit 0":`Exit ${command.exitCode}`} · {command.milliseconds} ms</span></div><pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-md border p-2 text-xs">{command.output}</pre></div>)}</div></DetailDisclosure>}
  </section>;
}
