import { Sandbox } from "@vercel/sandbox";
import { LabFailure, sandboxCreationFailure } from "./failure";
import { analyzeRepositoryFiles, isAllowedAnalysisPath, parsePublicGitHubRepository } from "../scanners/repositoryScanner";
import type { LabRecord, LabScan } from "../../shared/remediationEngine";
import { allowedPatchPath, applyExactEdit, safeLabPath } from "./patchPolicy";

export async function withSandbox<T>(state: LabRecord, work: (sandbox: Sandbox) => Promise<T>) {
  const repo = parsePublicGitHubRepository(state.repository);
  if (!/^[a-f0-9]{40}$/i.test(state.commit)) throw new LabFailure("Pinned commit", "Invalid pinned revision. Run a new repository assessment.");
  let sandbox: Sandbox;
  try {
    // Fetch the actual saved SHA explicitly rather than relying on the provider's
    // source-clone revision interpretation. No credentials or host env copied.
    sandbox = await Sandbox.create({ persistent: false, timeout: 180_000, resources: { vcpus: 1 }, networkPolicy: { allow: ["github.com"] }, env: { CI: "true", GIT_TERMINAL_PROMPT: "0", GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null", GIT_LFS_SKIP_SMUDGE: "1" } });
  } catch (error) { throw sandboxCreationFailure(error); }
  const git = async (step: string, args: string[], message: string) => {
    try {
      const result = await sandbox.runCommand("git", args);
      if (result.exitCode !== 0) throw new LabFailure(step, message);
      return result;
    } catch (error) {
      if (error instanceof LabFailure) throw error;
      throw new LabFailure(step, message);
    }
  };
  try {
    await git("Git initialization", ["init", "--quiet"], "Git could not initialize the isolated checkout.");
    await git("Pinned Git fetch", ["-c", "protocol.file.allow=never", "-c", "http.followRedirects=false", "fetch", "--quiet", "--depth=1", "--no-tags", repo.canonicalUrl + ".git", state.commit], "The exact saved commit could not be fetched from the public GitHub repository. Confirm the commit is still accessible and retry.");
    try { await sandbox.updateNetworkPolicy("deny-all"); }
    catch { throw new LabFailure("Network isolation", "Sandbox network isolation could not be established. No repository code was executed."); }
    await git("Git checkout", ["-c", "core.hooksPath=/dev/null", "checkout", "--quiet", "--detach", "FETCH_HEAD"], "The fetched revision could not be checked out.");
    const head = await git("Commit verification", ["rev-parse", "HEAD"], "The checked-out commit could not be read.");
    if ((await head.stdout()).trim().toLowerCase() !== state.commit.toLowerCase()) throw new LabFailure("Commit verification", "The checked-out revision differs from the saved assessment. No source changes were made.");
    return await work(sandbox);
  } finally { await sandbox.stop().catch(() => undefined); }
}
export async function readSource(s: Sandbox, path: string, maxBytes = 120_000) {
  if (!safeLabPath(path)) throw new LabFailure("Source path", "The source path is not supported by the isolated lab.");
  const bytes = await s.readFileToBuffer({ path });
  if (!bytes || bytes.length > maxBytes || bytes.includes(0)) throw new LabFailure("Source read", "A source file could not be read, is binary, or exceeds the configured size limit.");
  return bytes.toString("utf8");
}
export async function scanCopy(s: Sandbox, state: LabRecord, scope?: LabScan): Promise<LabScan> {
  const tree = await s.runCommand("git", ["ls-tree", "-r", "-l", "HEAD"]);
  const output = await tree.stdout();
  if (tree.exitCode || output.length > 300_000) throw new LabFailure("Repository tree", "The repository tree could not be enumerated or is too large for the lab.");
  const candidates = output.trim().split("\n").flatMap(line => {
    const match = line.match(/^100(?:644|755) blob [a-f0-9]+\s+(\d+)\t(.+)$/);
    if (!match) return [];
    const path = match[2]!, size = Number(match[1]);
    return isAllowedAnalysisPath(path, size) ? [{path,size}] : [];
  });
  const sorted = candidates.filter(f => safeLabPath(f.path)).sort((a,b) => Number(b.path === state.targetPath)-Number(a.path === state.targetPath) || a.path.localeCompare(b.path));
  let total = 0;
  const paths = scope?.files ?? sorted.filter(f => {
    if (total + f.size > 600_000) return false;
    total += f.size; return true;
  }).slice(0,40).map(f => f.path);
  if (!paths.includes(state.targetPath)) throw new LabFailure("Baseline scope", "The selected source is not an eligible tracked file in the exact saved commit.");
  const files: {path:string;content:string}[] = [];
  for (let i=0;i<paths.length;i+=6) files.push(...await Promise.all(paths.slice(i,i+6).map(async path => ({path,content:await readSource(s,path)}))));
  const findings = analyzeRepositoryFiles(parsePublicGitHubRepository(state.repository), state.commit, files).map(f => ({ findingKey:f.findingKey, algorithm:f.algorithm, path:f.assetName, risk:f.riskLevel, quantumVulnerable:f.quantumVulnerable }));
  return { files: paths, findings, incomplete: scope?.incomplete ?? paths.length !== candidates.length };
}
export async function replayPatch(s: Sandbox, state: LabRecord) {
  if (!state.patch || !state.approved || !allowedPatchPath(state.targetPath) || state.patch.path !== state.targetPath) throw new Error("Approved patch required.");
  const source = await readSource(s,state.targetPath);
  if (source !== state.source) throw new Error("Source differs from reviewed revision.");
  const changed = applyExactEdit(source,state.patch);
  if (Buffer.byteLength(changed) > 120_000) throw new Error("Patched source exceeds scan limit.");
  await s.writeFiles([{path:state.targetPath,content:Buffer.from(changed)}]);
  if (await readSource(s,state.targetPath) !== changed) throw new Error("Patch write verification failed.");
  const result = await s.runCommand("git", ["diff","--no-ext-diff","--no-textconv","--",state.targetPath]);
  const diff = await result.stdout();
  if (result.exitCode || !diff.trim() || diff.length > 50_000) throw new Error("Patch diff could not be verified.");
  return diff;
}
export async function validateCopy(s: Sandbox,state: LabRecord) {
  state.buildOk=false;
  state.testsOk=false;
  state.dependencyOk=false;
  if (/\.go$/i.test(state.targetPath)) {
    await s.updateNetworkPolicy("deny-all");
    const dir=state.targetPath.split("/").slice(0,-1).join("/");
    const pkg=dir?"./"+dir:".";
    const runGo=async(label:string,args:string[])=>{
      const start=Date.now();
      try {
        const result=await s.runCommand("timeout",["30s","env","GOTOOLCHAIN=local","GOPROXY=off","GOWORK=off","CGO_ENABLED=0","go",...args]);
        const output=(await result.stdout())+"\n"+(await result.stderr());
        state.commands.push({label,exitCode:result.exitCode,output:output.slice(-8000),milliseconds:Date.now()-start});
        return result.exitCode===0 ? output : null;
      } catch {
        state.commands.push({label,exitCode:null,output:"Offline Go command unavailable or timed out.",milliseconds:Date.now()-start});
        return null;
      }
    };
    if(await runGo("Go toolchain",["version"])===null) return;
    state.dependencyOk=(await runGo("Go dependencies",["list","-mod=readonly","-deps",pkg]))!==null;
    if(!state.dependencyOk) return;
    state.buildOk=(await runGo("Go build",["build","-mod=readonly",pkg]))!==null;
    if(!state.buildOk) return;
    const results=await runGo("Go tests",["test","-json","-count=1","-mod=readonly",pkg]);
    state.testsOk=!!results?.split("\n").some(line=>{
      try { const e=JSON.parse(line); return e.Action==="pass" && !!e.Test; } catch {return false;}
    });
    if(results!==null&&!state.testsOk) state.commands.push({label:"Go test evidence",exitCode:null,output:"No passing test case was recorded.",milliseconds:0});
    return;
  }
  if (!/\.[cm]?[jt]sx?$/i.test(state.targetPath)) {
    state.commands.push({label:"Build preflight",exitCode:null,output:"No matching build runner for this language. External verification required.",milliseconds:0});
    return;
  }
  // No repository-controlled process runs with internet access. Installation
  // uses the public registry only, with scripts disabled and zero app secrets.
  const tree = await s.runCommand("git",["ls-tree","HEAD","package.json","package-lock.json",".npmrc"]);
  const listed = await tree.stdout();
  if (tree.exitCode || !/^100(?:644|755) blob .*\tpackage\.json$/m.test(listed) || !/^100(?:644|755) blob .*\tpackage-lock\.json$/m.test(listed) || /\t\.npmrc$/m.test(listed)) {
    state.commands.push({label:"Build preflight",exitCode:null,output:"Unsupported project: root npm package.json and package-lock.json required; custom .npmrc is not allowed.",milliseconds:0}); return;
  }
  const manifest = JSON.parse(await readSource(s,"package.json"));
  if (typeof manifest.scripts?.build !== "string" || typeof manifest.scripts?.test !== "string") {
    state.commands.push({label:"Build preflight",exitCode:null,output:"Explicit build and test scripts are required.",milliseconds:0}); return;
  }
  const run = async (label:string,args:string[]) => {
    const start = Date.now();
    try {
      const result = await s.runCommand("timeout", ["35s","npm",...args]);
      const output = (await result.stdout()) + "\n" + (await result.stderr());
      state.commands.push({label,exitCode:result.exitCode,output:output.slice(-8000),milliseconds:Date.now()-start});
      return result.exitCode === 0;
    } catch { state.commands.push({label,exitCode:null,output:"Command could not complete in the isolated environment.",milliseconds:Date.now()-start}); return false; }
  };
  // Reject non-registry lockfile sources, including git and remote tarballs.
  const lock = JSON.parse(await readSource(s,"package-lock.json", 2_000_000));
  if (!lock.packages || Object.values(lock.packages).some((entry:any) => entry?.link || (entry?.resolved && !/^https:\/\/registry\.npmjs\.org\//.test(entry.resolved)))) {
    state.commands.push({label:"Dependency preflight",exitCode:null,output:"Only public npm registry dependencies are supported.",milliseconds:0});return;
  }
  await s.updateNetworkPolicy({allow:["registry.npmjs.org"]});
  let installed = false;
  try { installed = await run("npm ci (scripts disabled)",["ci","--ignore-scripts","--no-audit","--no-fund","--registry=https://registry.npmjs.org"]); }
  finally { await s.updateNetworkPolicy("deny-all"); }
  if (!installed) {state.dependencyOk=false;return;}
  state.dependencyOk = await run("Dependency integrity",["ls","--all"]);
  state.buildOk = await run("Build",["--ignore-scripts","run","build"]);
  state.testsOk = await run("Tests",["--ignore-scripts","test"]);
}
