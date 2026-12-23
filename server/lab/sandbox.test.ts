import { describe, expect, it, vi, beforeEach } from "vitest";
import { Sandbox } from "@vercel/sandbox";
import { withSandbox } from "./sandbox";
import type { LabRecord } from "../../shared/remediationEngine";
import { sandboxCreationFailure } from "./failure";
vi.mock("@vercel/sandbox",()=>({Sandbox:{create:vi.fn()}}));
const sha="a".repeat(40);
const state:LabRecord={repository:"https://github.com/example/project",commit:sha,targetPath:"VulnerableCrypto.java",targetKey:"test",stage:"select",commands:[]};
const result=(exitCode=0,out="")=>({exitCode,stdout:async()=>out,stderr:async()=>""});
const create=vi.mocked(Sandbox.create);
function fixture() {
  const history:string[]=[];
  const sandbox={
    runCommand:vi.fn(async (_command:string,args:string[])=>{
      history.push(args.includes("fetch")?"fetch":args[0]!);
      return result(0,args[0]==="rev-parse"?sha+"\n":"");
    }),
    updateNetworkPolicy:vi.fn(async ()=>{history.push("deny-all");}),
    stop:vi.fn(async ()=>{history.push("stop");}),
  };
  create.mockResolvedValue(sandbox as unknown as Sandbox);
  return {sandbox,history};
}
describe("pinned sandbox checkout",()=>{
  beforeEach(()=>vi.resetAllMocks());
  it("fetches the exact SHA, isolates network, checks out and verifies before analysis",async()=>{
    const {sandbox,history}=fixture();
    await withSandbox(state,async()=>{history.push("analyze");});
    expect(history).toEqual(["init","fetch","deny-all","-c","rev-parse","analyze","stop"]);
    expect(sandbox.runCommand.mock.calls[1]?.[1]).toContain(sha);
    expect(sandbox.runCommand.mock.calls[1]?.[1]).toContain("https://github.com/example/project.git");
    expect(create.mock.calls[0]?.[0]).not.toHaveProperty("source");
  });
  it("never runs analysis after a failed fetch, and stops the sandbox",async()=>{
    const {sandbox,history}=fixture();
    sandbox.runCommand.mockImplementationOnce(async()=>result()).mockImplementationOnce(async()=>result(128));
    const work=vi.fn();
    await expect(withSandbox(state,work)).rejects.toMatchObject({step:"Pinned Git fetch"});
    expect(work).not.toHaveBeenCalled();
    expect(history).toContain("stop");
  });
  it("rejects a mismatched checkout",async()=>{
    const {sandbox}=fixture();
    sandbox.runCommand.mockImplementation(async()=>result());
    const work=vi.fn();
    await expect(withSandbox(state,work)).rejects.toMatchObject({step:"Commit verification"});
    expect(work).not.toHaveBeenCalled();
    expect(sandbox.stop).toHaveBeenCalled();
  });
  it("classifies quota and authentication without leaking provider details",()=>{
    expect(sandboxCreationFailure({response:{status:401},message:"secret"})).toMatchObject({step:"Sandbox authentication"});
    expect(sandboxCreationFailure({response:{status:402},message:"secret"})).toMatchObject({step:"Sandbox quota"});
    expect(sandboxCreationFailure({response:{status:403},message:"secret"}).message).not.toContain("secret");
  });
});
