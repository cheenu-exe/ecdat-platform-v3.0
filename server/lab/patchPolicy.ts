import { z } from "zod";
import type { LabPatch } from "../../shared/remediationEngine";

export function safeLabPath(path: string) {
  return path.length <= 240 && /^[a-zA-Z0-9_./-]+$/.test(path) && !path.startsWith("/") &&
    path.split("/").every(part => part && part !== "." && part !== ".." && !part.startsWith(".")) &&
    !/(^|\/)(node_modules|vendor|dist|build|coverage)(\/|$)/i.test(path);
}

export function allowedPatchPath(path: string) {
  return safeLabPath(path) && /\.(?:ts|tsx|js|jsx|mjs|cjs|py|java|go|rs|cs|c|cpp|h|hpp)$/i.test(path) &&
    !/(^|\/)(?:tests?|__tests__|specs?)(?:[./_-]|$)/i.test(path) && !/\.(?:test|spec)\./i.test(path) && !/(^|\/)(?:package-lock|pnpm-lock|yarn-lock|secrets?|credentials?|private[-_]key)(?:[./_-]|$)/i.test(path);
}
const edit = z.object({ before: z.string().min(1).max(12000), after: z.string().max(18000), rationale: z.string().min(1).max(2000), caveats: z.string().max(2000) }).strict();

export function parseLabPatch(raw: string, path: string, source: string): LabPatch {
  if (!allowedPatchPath(path)) throw new Error("Only the selected regular source file can be edited.");
  const value = edit.parse(JSON.parse(raw));
  const start = source.indexOf(value.before);
  if (start < 0 || source.indexOf(value.before, start + 1) !== -1 || value.before === value.after) throw new Error("The proposal must identify one unique existing source fragment and make a real change.");
  if (!value.after.trim()) throw new Error("Removing code without a replacement is not an accepted remediation.");
  return { path, ...value };
}
export function applyExactEdit(source: string, patch: LabPatch) {
  const start = source.indexOf(patch.before);
  if (start < 0 || source.indexOf(patch.before, start + 1) !== -1) throw new Error("The approved source fragment no longer matches the pinned copy.");
  return source.slice(0, start) + patch.after + source.slice(start + patch.before.length);
}
