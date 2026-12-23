import { Sandbox } from "@vercel/sandbox";
import { analyzeRepositoryFiles, isAllowedAnalysisPath, parsePublicGitHubRepository } from "../scanners/repositoryScanner";
import type { LabRecord, LabScan } from "../../shared/remediationEngine";
import { allowedPatchPath, applyExactEdit, safeLabPath } from "./patchPolicy";

export function repositoryRoot(state: LabRecord) { return parsePublicGitHubRepository(state.repository).repository; }
export async function withSandbox<T>(state: LabRecord, work: (sandbox: Sandbox) => Promise<T>) {
  const repo = parsePublicGitHubRepository(state.repository);
  if (!/^[a-f0-9]{40}$/i.test(state.commit)) throw new Error("Invalid pinned revision.");
  const sandbox = await Sandbox.create({ source: { type: "git", url: repo.canonicalUrl, revision: state.commit, depth: 1 }, persistent: false, timeout: 180_000, resources: { vcpus: 1 }, networkPolicy: { allow: ["github.com"] }, env: { CI: "true", GIT_TERMINAL_PROMPT: "0" } });
  try {
    await sandbox.updateNetworkPolicy("deny-all");
    const head = await sandbox.runCommand("git", ["-C", repo.repository, "rev-parse", "HEAD"]);
    if (head.exitCode !== 0 || (await head.stdout()).trim() !== state.commit) throw new Error("Pinned revision could not be verified.");
    return await work(sandbox);
  } finally { await sandbox.stop().catch(() => undefined); }
}
export async function readSource(s: Sandbox, state: LabRecord, path: string, maxBytes = 120_000) {
  if (!safeLabPath(path)) throw new Error("Unsupported source path.");
  const bytes = await s.readFileToBuffer({ path: `${repositoryRoot(state)}/${path}` });
  if (!bytes || bytes.length > maxBytes || bytes.includes(0)) throw new Error("Source unavailable or exceeds scan limits.");
  return bytes.toString("utf8");
}
export async function scanCopy(s: Sandbox, state: LabRecord, scope?: LabScan): Promise<LabScan> {
  const tree = await s.runCommand("git", ["-C", repositoryRoot(state), "ls-tree", "-r", "-l", "HEAD"]);
  const output = await tree.stdout();
  if (tree.exitCode || output.length > 300_000) throw new Error("Repository tree unavailable or too large.");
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
  if (!paths.includes(state.targetPath)) throw new Error("Selected source is not inside the scan scope.");
  const files: {path:string;content:string}[] = [];
  for (let i=0;i<paths.length;i+=6) files.push(...await Promise.all(paths.slice(i,i+6).map(async path => ({path,content:await readSource(s,state,path)}))));
  const findings = analyzeRepositoryFiles(parsePublicGitHubRepository(state.repository), state.commit, files).map(f => ({ findingKey:f.findingKey, algorithm:f.algorithm, path:f.assetName, risk:f.riskLevel, quantumVulnerable:f.quantumVulnerable }));
  return { files: paths, findings, incomplete: scope?.incomplete ?? paths.length !== candidates.length };
}
export async function replayPatch(s: Sandbox, state: LabRecord) {
  if (!state.patch || !state.approved || !allowedPatchPath(state.targetPath) || state.patch.path !== state.targetPath) throw new Error("Approved patch required.");
  const source = await readSource(s,state,state.targetPath);
  if (source !== state.source) throw new Error("Source differs from reviewed revision.");
  const changed = applyExactEdit(source,state.patch);
  if (Buffer.byteLength(changed) > 120_000) throw new Error("Patched source exceeds scan limit.");
  await s.writeFiles([{path:`${repositoryRoot(state)}/${state.targetPath}`,content:Buffer.from(changed)}]);
  if (await readSource(s,state,state.targetPath) !== changed) throw new Error("Patch write verification failed.");
  const result = await s.runCommand("git", ["-C",repositoryRoot(state),"diff","--no-ext-diff","--no-textconv","--",state.targetPath]);
  const diff = await result.stdout();
  if (result.exitCode || !diff.trim() || diff.length > 50_000) throw new Error("Patch diff could not be verified.");
  return diff;
}
export async function validateCopy(s: Sandbox,state: LabRecord) {
  // No repository-controlled process runs with internet access. Installation
  // uses the public registry only, with scripts disabled and zero app secrets.
  const tree = await s.runCommand("git",["-C",repositoryRoot(state),"ls-tree","HEAD","package.json","package-lock.json",".npmrc"]);
  const listed = await tree.stdout();
  if (tree.exitCode || !/^100(?:644|755) blob .*\tpackage\.json$/m.test(listed) || !/^100(?:644|755) blob .*\tpackage-lock\.json$/m.test(listed) || /\t\.npmrc$/m.test(listed)) {
    state.commands.push({label:"Build preflight",exitCode:null,output:"Unsupported project: root npm package.json and package-lock.json required; custom .npmrc is not allowed.",milliseconds:0}); return;
  }
  const manifest = JSON.parse(await readSource(s,state,"package.json"));
  if (typeof manifest.scripts?.build !== "string" || typeof manifest.scripts?.test !== "string") {
    state.commands.push({label:"Build preflight",exitCode:null,output:"Explicit build and test scripts are required.",milliseconds:0}); return;
  }
  const run = async (label:string,args:string[]) => {
    const start = Date.now();
    try {
      const result = await s.runCommand("timeout", ["35s","npm","--prefix",repositoryRoot(state),...args]);
      const output = (await result.stdout()) + "\n" + (await result.stderr());
      state.commands.push({label,exitCode:result.exitCode,output:output.slice(-8000),milliseconds:Date.now()-start});
      return result.exitCode === 0;
    } catch { state.commands.push({label,exitCode:null,output:"Command could not complete in the isolated environment.",milliseconds:Date.now()-start}); return false; }
  };
  // Reject non-registry lockfile sources, including git and remote tarballs.
  const lock = JSON.parse(await readSource(s,state,"package-lock.json", 2_000_000));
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
