import { describe,it,expect } from "vitest";
import { allowedPatchPath, parseLabPatch, applyExactEdit } from "./patchPolicy";
import { compareLabScans, nextLabStage } from "../../shared/remediationEngine";
const observation={findingKey:"rsa",algorithm:"RSA",path:"src/crypto.ts",risk:"High",quantumVulnerable:true};
const baseline={files:["src/crypto.ts"],findings:[observation],incomplete:false};
const after={...baseline,findings:[]};
describe("lab execution invariants",()=>{
  it("accepts only one exact replacement of the selected regular source",()=>{
    const patch=parseLabPatch(JSON.stringify({before:"old()",after:"replacement()",rationale:"review",caveats:"test"}),"src/crypto.ts","const x = old();");
    expect(applyExactEdit("const x = old();",patch)).toBe("const x = replacement();");
    expect(()=>applyExactEdit("old(); old();",patch)).toThrow();
    expect(()=>applyExactEdit("unrelated()",patch)).toThrow();
    expect(allowedPatchPath("../crypto.ts")).toBe(false);
    expect(allowedPatchPath("src/crypto.test.ts")).toBe(false);
    expect(allowedPatchPath("package.json")).toBe(false);
  });
  it("requires validated equal and complete scope",()=>{
    expect(compareLabScans(baseline,after,"rsa",true).verdict).toBe("improved");
    expect(compareLabScans(baseline,after,"rsa",false).verdict).toBe("inconclusive");
    expect(compareLabScans({...baseline,incomplete:true},after,"rsa",true).verdict).toBe("inconclusive");
    expect(compareLabScans(baseline,{...after,files:[]},"rsa",true).verdict).toBe("inconclusive");
    expect(compareLabScans(baseline,baseline,"rsa",true).verdict).toBe("unresolved");
    expect(compareLabScans(baseline,{...after,findings:[{...observation,findingKey:"new"}]},"rsa",true).verdict).toBe("unresolved");
    expect(nextLabStage("recommend")).toBe("patch");
    expect(nextLabStage("verify")).toBeUndefined();
  });
});
