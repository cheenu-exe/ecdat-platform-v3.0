import type { LabRecord, LabScan } from "@shared/remediationEngine";

type Cell = { text: string; tone?: "positive" | "warning" | "danger" | "muted" };
export type VerificationRow = { label: string; before: Cell; after: Cell };
const value=(text:string,tone?:Cell["tone"]):Cell=>({text,tone});
const missing=value("Pending rescan","muted");
const notAssessed=value("Not assessed","muted");
const validation=(flag:boolean|undefined)=>flag===true?value("Exit 0 · passed","positive"):flag===false?value("Failed","danger"):value("Unverified","warning");

function count(scan:LabScan|undefined,filter:(finding:LabScan["findings"][number])=>boolean):number|null {
  return scan ? scan.findings.filter(filter).length : null;
}
function countCell(n:number|null,after=false):Cell { return n===null ? after?missing:notAssessed : value(String(n)); }

export function buildVerificationEvidence(state:LabRecord) {
  const {baseline,after,comparison}=state;
  const beforeQuantum=count(baseline,f=>f.quantumVulnerable);
  const afterQuantum=count(after,f=>f.quantumVulnerable);
  const beforeCritical=count(baseline,f=>f.risk.toLowerCase()==="critical");
  const afterCritical=count(after,f=>f.risk.toLowerCase()==="critical");
  const original=baseline?.findings.find(f=>f.findingKey===state.targetKey);
  const remaining=after?.findings.find(f=>f.findingKey===state.targetKey);
  const equalScope=Boolean(baseline&&after&&JSON.stringify([...baseline.files].sort())===JSON.stringify([...after.files].sort()));
  const comparable=Boolean(equalScope&&!baseline?.incomplete&&!after?.incomplete);
  const difference=beforeQuantum!==null&&afterQuantum!==null&&comparable ? beforeQuantum-afterQuantum:null;
  const percent=difference!==null&&beforeQuantum!==null&&beforeQuantum>0 ? Math.abs(difference)/beforeQuantum*100:null;
  const verified=state.stage==="verify"&&comparison?.verdict==="improved"&&comparable&&state.buildOk===true&&state.testsOk===true&&state.dependencyOk===true&&comparison.targetRemoved&&difference!==null&&difference>0;
  const verdict=verified?"improved":state.stage==="verify"&&comparison?.verdict==="unresolved"?"unresolved":state.stage==="verify"&&comparison?"inconclusive":"pending";
  const status=verdict==="improved"?value("Improved · checks passed","positive"):verdict==="unresolved"?value("Unresolved","warning"):verdict==="inconclusive"?value("Inconclusive","warning"):value("Pending comparison","muted");
  const scope=(scan:LabScan|undefined,isAfter=false)=>!scan?isAfter?missing:notAssessed:scan.incomplete?value("Incomplete","warning"):value("Bounded scan");
  const exposure= !after ? missing : !original ? value("Baseline not reproduced","warning") : remaining ? value("Still detected","danger") : !comparable ? value("Not observed · scope uncertain","warning") : value("No longer detected",verified?"positive":"warning");
  const rows:VerificationRow[]=[
    {label:"Quantum-vulnerable findings",before:countCell(beforeQuantum),after:countCell(afterQuantum,true)},
    {label:"Critical findings",before:countCell(beforeCritical),after:countCell(afterCritical,true)},
    {label:(original?.algorithm??"Selected finding")+" exposure",before:baseline?original?value("Detected","danger"):value("Not reproduced","warning"):notAssessed,after:exposure},
    {label:"Files inspected",before:countCell(baseline?.files.length??null),after:countCell(after?.files.length??null,true)},
    {label:"Scan coverage",before:scope(baseline),after:scope(after,true)},
    {label:"Dependency integrity",before:notAssessed,after:validation(state.dependencyOk)},
    {label:"Build",before:notAssessed,after:validation(state.buildOk)},
    {label:"Tests",before:notAssessed,after:validation(state.testsOk)},
    {label:"Verification status",before:value("Pending","muted"),after:status},
  ];
  return {rows,beforeQuantum,afterQuantum,difference,percent,comparable,equalScope,verdict,verified,status};
}
