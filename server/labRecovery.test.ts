import {configurationReview,reviewReason} from "../shared/labEligibility";
import { expect, test, vi } from "vitest";
import type { LabRecord } from "../shared/remediationEngine";
import { invokeGeminiAnalyst } from "./_core/gemini";
import { prepareProposal } from "./lab/proposal";
import { validateCopy } from "./lab/sandbox";
vi.mock("@vercel/sandbox",()=>({Sandbox:{}}));
vi.mock("./scanners/repositoryScanner",()=>({}));

function job():LabRecord {
  return {repository:"fixture",commit:"0".repeat(40),stage:"plan",commands:[],targetPath:"src/sample.go",targetKey:"a",source:"old",
    baseline:{files:["src/sample.go"],incomplete:false,findings:[{findingKey:"a",path:"src/sample.go",risk:"High",algorithm:"ECDSA",quantumVulnerable:true}]},
    strategy:{target:"review",source:"pqc-guidance",approved:true,rationale:"test",validationGates:[]}};
}
const patch={before:"old",after:"new",rationale:"fixture",caveats:"review"};
test("native generation accepts complete JSON and sanitizes provider errors",async()=>{
  vi.stubEnv("GEMINI_API_KEY","fixture");
  vi.stubEnv("GEMINI_MODEL","gemini-fixture");
  try {
    const run=(response:Response)=>invokeGeminiAnalyst("fixture",[{role:"user",content:"fixture"}],async()=>response,true);
    const output=await run(Response.json({candidates:[{finishReason:"STOP",content:{parts:[{text:JSON.stringify(patch)}]}}]}));
    expect(JSON.parse(output)).toEqual(patch);
    for(const status of [400,403,404,429,503]){
      const message=await run(new Response("sensitive text",{status})).catch((e:Error)=>e.message);
      expect(message).toContain(String(status));
      expect(message).not.toContain("sensitive text");
    }
    await expect(run(Response.json({candidates:[{finishReason:"MAX_TOKENS"}]}))).rejects.toThrow(/truncated/);
  }finally{vi.unstubAllEnvs();}
});
test("no AI without consent, manual proposals work without credentials",async()=>{
  const state=job(),ai=vi.fn(async()=>JSON.stringify(patch));
  await expect(prepareProposal(state,{},ai,true)).rejects.toThrow();
  await prepareProposal(state,{manual:{before:"old",after:"new",rationale:"review"}},ai,false);
  expect(ai).not.toHaveBeenCalled();
  expect(state.patchSource).toBe("manual");
  expect(state.approved).not.toBe(true);
});
test("declined edits never turn into patches",async()=>{
  const state=job();
  await expect(prepareProposal(state,{allowAI:true},async()=>JSON.stringify({...patch,before:""}),true)).rejects.toThrow(/single-file/);
  expect(state.patch).toBeUndefined();
});
test("Go requires passing tests in the selected package and does not invoke npm",async()=>{
  for(const passing of [false,true]){
    const state=job();
    const sandbox={updateNetworkPolicy:vi.fn(),runCommand:vi.fn(async (_cmd:string,args:string[])=>{
      expect(args).not.toContain("npm");
      if(args.includes("test"))expect(args).toContain("./src");
      return {exitCode:0,stdout:async()=>passing?'{"Action":"pass","Test":"TestFixture"}':'{"Action":"pass"}',stderr:async()=>""};
    })};
    await validateCopy(sandbox as unknown as Parameters<typeof validateCopy>[0],state);
    expect(state.testsOk).toBe(passing);
    expect(sandbox.updateNetworkPolicy).toHaveBeenCalledWith("deny-all");
  }
});

test("unavailable model uses one listed Flash generation model",async()=>{
  vi.stubEnv("GEMINI_API_KEY","fixture");
  vi.stubEnv("GEMINI_MODEL","gemini-fixture");
  try {
    const urls:string[]=[];
    const value=await invokeGeminiAnalyst("fixture",[{role:"user",content:"fixture"}],async url=>{
      urls.push(String(url));
      if(urls.length===1)return new Response("",{status:404});
      if(urls.length===2)return Response.json({models:[
        {name:"models/gemini-9-flash",supportedGenerationMethods:["embedContent"]},
        {name:"models/gemini-flash-latest",supportedGenerationMethods:["generateContent"]}]});
      return Response.json({candidates:[{finishReason:"STOP",content:{parts:[{text:JSON.stringify(patch)}]}}]});
    },true);
    expect(urls).toHaveLength(3);
    expect(urls[2]).toMatch(/gemini-flash-latest:generateContent$/);
    expect(JSON.parse(value)).toEqual(patch);
  }finally{vi.unstubAllEnvs();}
});

test("repository configuration is reviewable without being classified as a demo",()=>{
 const file={assetName:"nginx.conf",assetType:"Configuration file",quantumVulnerable:false};
 const sha="a".repeat(40);
 expect(reviewReason(false,file,sha)).toMatch(/Configuration review/);
 expect(reviewReason(true,file,sha)).toMatch(/demonstration/);
 const source={assetName:"src/main.go",assetType:"Source file",quantumVulnerable:true};
 expect(reviewReason(false,source,sha)).toBeNull();
 expect(reviewReason(false,source)).toMatch(/revision/);
});

test("only pinned repository NGINX findings can create configuration jobs",()=>{
 const f={findingKey:"repo-config-weak-cipher-123",assetName:"nginx.conf"};
 const rev="a".repeat(40);
 expect(configurationReview(false,f,rev)).toBe(true);
 expect(configurationReview(true,f,rev)).toBe(false);
 expect(configurationReview(false,f)).toBe(false);
 expect(configurationReview(false,{...f,assetName:"../nginx.conf"},rev)).toBe(false);
});
