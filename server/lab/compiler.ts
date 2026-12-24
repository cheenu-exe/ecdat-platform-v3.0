import type { LabMigrationTask } from "../../shared/remediationEngine";

export type MigrationCompilerInput = {
  path: string;
  source: string;
  manifest?: string;
  strategy: { target: string; rationale: string; validationGates: string[] };
  relatedSources?: Array<{ path: string; source: string }>;
  scopeIncomplete?: boolean;
};

const task = (
  id: string,
  title: string,
  detail: string,
  status: LabMigrationTask["status"] = "required",
  blocking = false,
): LabMigrationTask => ({ id, title, detail, status, blocking });

/**
 * Compiles a planner strategy into reviewable engineering work.
 *
 * This is intentionally a conservative source-analysis pass, not a full
 * language-server/AST implementation. It never treats textual matches as
 * proof of protocol compatibility or silently rewrites a multi-party design.
 */
export function compileMigrationTasks(input: MigrationCompilerInput): LabMigrationTask[] {
  const { source, strategy } = input;
  const tasks: LabMigrationTask[] = [
    task("role-confirmation", "Confirm cryptographic role",
      "Trace the selected operation to its actual runtime use and confirm whether it performs signing, key establishment, encryption, or hashing."),
  ];

  const imports = Array.from(source.matchAll(/^\s*import\s+(?:.+?\s+from\s+)?["']([^"']+)["']|require\(["']([^"']+)["']\)|from\s+["']([^"']+)["']/gm))
    .map(match => match[1] ?? match[2] ?? match[3]).filter(Boolean);
  const builtins = new Set(["assert","buffer","child_process","crypto","events","fs","http","https","net","os","path","stream","tls","url","util","worker_threads"]);
  const packages = Array.from(new Set(imports.map(name => name!.startsWith("@") ? name!.split("/").slice(0, 2).join("/") : name!.split("/")[0]).filter(name => !name!.startsWith(".") && !name!.startsWith("@/") && !name!.startsWith("@shared/") && !name!.startsWith("@client/") && !name!.startsWith("@server/") && !name!.startsWith("node:") && !builtins.has(name!))));
  let declared: string[] = [];
  try {
    const parsed = input.manifest ? JSON.parse(input.manifest) : {};
    declared = [...Object.keys(parsed.dependencies ?? {}), ...Object.keys(parsed.devDependencies ?? {})];
  } catch { /* malformed manifests remain a review item */ }
  const unresolved = packages.filter(name => !declared.includes(name));
  tasks.push(task("dependency-provider", "Resolve providers and dependencies",
    packages.length
      ? "Imports observed: " + packages.join(", ") + (unresolved.length ? ". Not declared in the captured root manifest: " + unresolved.join(", ") : ". Confirm versions, provider capabilities, and transitive dependencies.")
      : "No external provider import was identified in the selected source. Confirm whether the runtime obtains cryptographic services through another module or platform API.",
    input.manifest && unresolved.length ? "blocked" : "required", Boolean(input.manifest && unresolved.length > 0)));

  const exportedNames = Array.from(source.matchAll(/\b(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)|\bexport\s+(?:const|let|var|class)\s+([A-Za-z_$][\w$]*)/g))
    .map(match => match[1] ?? match[2]).filter(Boolean);
  const callers = (input.relatedSources ?? []).flatMap(file => exportedNames.some(name => new RegExp("\\b" + name!.replace(/[.*+?^${}()|[\\]\\]/g, "\\$&") + "\\s*\\(").test(file.source))
    ? [file.path] : []);
  tasks.push(task("caller-impact", "Map callers and consumers",
    exportedNames.length
      ? callers.length
        ? "Potential in-repository callers of exported helpers were found in the inspected baseline scope: " + callers.join(", ") + ". Review every call site and public API consumer before approving a change." + (input.scopeIncomplete ? " The repository scan was incomplete; additional callers may exist." : "")
        : "Exported helpers were identified (" + exportedNames.join(", ") + "), but no call sites were found in the supplied source context. External/public consumers still require review." + (input.scopeIncomplete ? " The repository scan was incomplete; this is not proof that no callers exist." : "")
      : "No exported helper was identified. Trace call sites, wrappers, and runtime consumers manually.",
    "required", false));

  const keyEstablishment = /key establishment|key exchange|key agreement|ml-kem/i.test(strategy.target);
  const ecdh = /createECDH|createDiffieHellman|\bECDH\b|\bX25519\b|KeyAgreement|getInstance\(["']DH["']/i.test(source);
  const protocolSignals = /tls|https|websocket|socket|handshake|client|server|peer|gateway|negotiate|protocol/i.test(source);
  if (keyEstablishment || ecdh) {
    tasks.push(task("protocol-compatibility", "Design protocol and peer compatibility",
      ecdh
        ? "The source contains a key-agreement primitive. A hybrid ML-KEM migration requires both endpoints (and any gateways) to negotiate compatible key material, versioning, transcript/KDF handling, and rollback. A single-file primitive substitution is not a valid migration."
        : "Confirm both sides of the key-establishment boundary, negotiated algorithms, wire format, provider support, and downgrade/rollback behavior.",
      protocolSignals ? "required" : "blocked", true));
  } else {
    tasks.push(task("protocol-compatibility", "Validate protocol compatibility",
      "Identify external consumers, serialized formats, certificate/signature expectations, and rollback behavior before changing the cryptographic interface."));
  }

  tasks.push(task("transformation-scope", "Define transformation scope",
    "The current lab patcher edits one exact contiguous fragment in one file. Multi-file changes, API changes, protocol negotiation, dependency installation, and key lifecycle changes must be designed and reviewed separately.",
    "required", false));

  const targetRequiresDesign = keyEstablishment && ecdh;
  tasks.push(task("execution-readiness", "Confirm implementation readiness",
    targetRequiresDesign
      ? "Blocked from automatic single-file transformation until the protocol-level hybrid design and peer compatibility are documented. A deterministic or AI-generated one-file edit must not be treated as a complete PQC migration."
      : "A proposal may be generated after the required source, dependency, caller, and compatibility checks are reviewed.",
    targetRequiresDesign ? "blocked" : "required", targetRequiresDesign));

  return tasks;
}

export function hasBlockingMigrationTasks(tasks: LabMigrationTask[]): boolean {
  return tasks.some(item => item.blocking && item.status === "blocked");
}
