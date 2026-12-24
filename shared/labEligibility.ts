export function safeLabPath(path: string) {
  return path.length <= 240 && /^[a-zA-Z0-9_./-]+$/.test(path) && !path.startsWith("/") &&
    path.split("/").every(part => part && part !== "." && part !== ".." && !part.startsWith(".")) &&
    !/(^|\/)(node_modules|vendor|dist|build|coverage)(\/|$)/i.test(path);
}

export function allowedPatchPath(path: string) {
  return safeLabPath(path) && /\.(?:ts|tsx|js|jsx|mjs|cjs|py|java|go|rs|cs|c|cpp|h|hpp)$/i.test(path) &&
    !/(^|\/)(?:tests?|__tests__|specs?)(?:[./_-]|$)/i.test(path) && !/\.(?:test|spec)\./i.test(path) && !/(^|\/)(?:package-lock|pnpm-lock|yarn-lock|secrets?|credentials?|private[-_]key)(?:[./_-]|$)/i.test(path);
}
export function reviewReason(demo:boolean, finding:{assetType:string;assetName:string;quantumVulnerable:boolean}, revision?:string|null) {
  if (demo) return "This demonstration has no pinned repository to patch.";
  if (finding.assetType==="Configuration file" || /\.conf$/i.test(finding.assetName))
    return "Configuration review · The lab cannot automatically patch or validate this configuration file. Track the change in the planner and verify it in its target environment.";
  if (finding.assetType!=="Source file") return "This asset requires manual review. Automatic patches are limited to source files.";
  if (!finding.quantumVulnerable) return "This finding is outside the quantum migration workflow. Track it in the planner.";
  if (!allowedPatchPath(finding.assetName)) return "This source path or file type is excluded from automatic patching.";
  if (!revision || !/^[a-f0-9]{40}$/i.test(revision)) return "No pinned revision was recorded. Run a fresh repository assessment.";
  return null;
}

export function configurationReview(demo:boolean, finding:{assetName:string;findingKey:string}, revision?:string|null) {
  return !demo && /^[a-f0-9]{40}$/i.test(revision??"") && safeLabPath(finding.assetName)
    && /(^|\/)nginx\.conf$/i.test(finding.assetName) && finding.findingKey.startsWith("repo-config-weak-cipher-");
}
