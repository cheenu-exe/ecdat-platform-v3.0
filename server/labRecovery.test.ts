import {configurationReview,reviewReason} from "../shared/labEligibility";
import { expect, test, vi } from "vitest";
import type { LabRecord } from "../shared/remediationEngine";
import { invokeOpenRouterAnalyst } from "./_core/openrouter";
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
test("OpenRouter routes analyst and lab output with server credentials",async()=>{
  vi.stubEnv("OPENROUTER_API_KEY","fixture");
  vi.stubEnv("OPENROUTER_MODEL","");
  try {
    for(const mode of [true,false]){
      const payload=mode?patch:{content:"answer",focusFindingKey:null};
      const result=await invokeOpenRouterAnalyst("test",[{role:"user",content:"test"}],async(url,init)=>{
        expect(String(url)).toBe("https://openrouter.ai/api/v1/chat/completions");
        expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer fixture");
        const request=JSON.parse(String(init?.body));
        expect(request.models).toEqual(["openrouter/free"]);
        expect(request.response_format.json_schema.schema.required).toEqual(Object.keys(payload));
        return Response.json({choices:[{finish_reason:"stop",message:{content:JSON.stringify(payload)}}]});
      },mode);
      expect(JSON.parse(result)).toEqual(payload);
    }
    for(const status of [401,402,404,429,503]){
      await expect(invokeOpenRouterAnalyst("test",[],async()=>new Response("private",{status}),true)).rejects.toThrow("OpenRouter "+status);
    }
    await expect(invokeOpenRouterAnalyst("test",[],async()=>Response.json({choices:[{finish_reason:"length"}]}),true)).rejects.toThrow(/truncated/);
    vi.stubEnv("OPENROUTER_API_KEY","");
    await expect(invokeOpenRouterAnalyst("test",[])).rejects.toThrow(/OPENROUTER_API_KEY/);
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
