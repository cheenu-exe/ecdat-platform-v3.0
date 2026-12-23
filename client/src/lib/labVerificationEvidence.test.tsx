import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { compareLabScans, type LabRecord, type LabScan } from "@shared/remediationEngine";
import { buildVerificationEvidence } from "./labVerificationEvidence";
import { LabVerificationEvidence } from "@/components/LabVerificationEvidence";

const rsa={findingKey:"rsa",algorithm:"RSA",path:"src/crypto.java",risk:"Critical",quantumVulnerable:true};
const aes={findingKey:"aes",algorithm:"AES",path:"src/crypto.java",risk:"Low",quantumVulnerable:false};
const ecc={findingKey:"ecc",algorithm:"ECC",path:"src/crypto.java",risk:"High",quantumVulnerable:true};
const baseline:LabScan={files:["src/crypto.java"],findings:[rsa,aes,ecc],incomplete:false};
const after:LabScan={...baseline,findings:[aes,ecc]};
const initial:LabRecord={repository:"owner/project",commit:"1234567890abcdef",targetPath:rsa.path,targetKey:rsa.findingKey,stage:"select",commands:[]};
const complete:LabRecord={...initial,stage:"verify",baseline,after,buildOk:true,testsOk:true,dependencyOk:true,comparison:compareLabScans(baseline,after,"rsa",true)};
const metric=(record:LabRecord,label:string)=>buildVerificationEvidence(record).rows.find(row=>row.label===label);
describe("real remediation verification evidence",()=>{
  it("derives counts, target exposure, reduction and verified status from scan results",()=>{
    const model=buildVerificationEvidence(complete);
    expect(model).toMatchObject({beforeQuantum:2,afterQuantum:1,difference:1,percent:50,verified:true,verdict:"improved"});
    expect(metric(complete,"Critical findings")).toMatchObject({before:{text:"1"},after:{text:"0"}});
    expect(metric(complete,"RSA exposure")?.after.text).toBe("No longer detected");
    expect(metric(complete,"Files inspected")?.after.text).toBe("1");
  });
  it("does not invent absent scan counts or validation passes",()=>{
    const model=buildVerificationEvidence(initial);
    expect(model).toMatchObject({beforeQuantum:null,afterQuantum:null,difference:null,percent:null,verified:false,verdict:"pending"});
    expect(metric(initial,"Quantum-vulnerable findings")).toMatchObject({before:{text:"Not assessed"},after:{text:"Pending rescan"}});
    expect(metric(initial,"Tests")?.after.text).toBe("Unverified");
  });
  it("withholds verification when any actual validation is absent",()=>{
    for(const key of ["buildOk","dependencyOk","testsOk"] as const){
      const record={...complete,[key]:undefined};
      expect(buildVerificationEvidence(record)).toMatchObject({verified:false,verdict:"inconclusive"});
    }
  });
  it("marks incomplete or differing scan scopes as noncomparable",()=>{
    for(const scan of [{...after,incomplete:true},{...after,files:["other.java"]}]){
      const record={...complete,after:scan,comparison:compareLabScans(baseline,scan,"rsa",true)};
      expect(buildVerificationEvidence(record)).toMatchObject({verified:false,verdict:"inconclusive",difference:null,percent:null,comparable:false});
      expect(metric(record,"RSA exposure")?.after.text).toBe("Not observed · scope uncertain");
    }
  });
  it("does not claim improvement before comparison or with unresolved findings",()=>{
    expect(buildVerificationEvidence({...complete,stage:"rescan",comparison:undefined})).toMatchObject({verified:false,verdict:"pending"});
    const regressed:LabScan={...baseline,findings:[rsa,aes,ecc,{...ecc,findingKey:"new"}]};
    const record={...complete,after:regressed,comparison:compareLabScans(baseline,regressed,"rsa",true)};
    expect(buildVerificationEvidence(record)).toMatchObject({difference:-1,percent:50,verified:false,verdict:"unresolved"});
  });
  it("renders actual counts, green verdict only after validated improvement, and no fixture values",()=>{
    const markup=renderToStaticMarkup(<LabVerificationEvidence state={complete} jobId="job-actual"/>);
    expect(markup).toContain("Risk reduction evidence");
    expect(markup).toContain("1 finding fewer · 50.0% decrease");
    expect(markup).toContain('data-verdict="improved"');
    expect(markup).toContain("job-actual");
    expect(markup).not.toContain("82 / 100");
    const unverified=renderToStaticMarkup(<LabVerificationEvidence state={{...complete,testsOk:undefined}} jobId="job-actual"/>);
    expect(unverified).toContain('data-verdict="inconclusive"');
    expect(unverified).not.toContain('data-tone="after-good"');
    expect(unverified).not.toContain("Risk reduction supported in the isolated workspace");
  });
});
