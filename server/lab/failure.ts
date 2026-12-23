/** Fixed diagnostics only: never send provider responses, tokens, or raw stderr. */
export class LabFailure extends Error {
  constructor(readonly step: string, message: string) {
    super(message);
    this.name = "LabFailure";
  }
}

export function sandboxCreationFailure(error: unknown): LabFailure {
  const e = error as { name?: string; response?: { status?: number }; message?: string } | null;
  const status = e?.response?.status;
  const name = e?.name ?? "";
  if (name === "VercelOidcContextError" || name === "LocalOidcContextError" || /could not get credentials from oidc context/i.test(e?.message ?? "") || status === 401) {
    return new LabFailure("Sandbox authentication", "Vercel Sandbox authentication failed. Check OIDC and system environment variable access in the ECDAT project, then redeploy.");
  }
  if (status === 402 || status === 429) return new LabFailure("Sandbox quota", "Vercel Sandbox quota or rate limit was reached. Check your Sandbox usage before retrying.");
  if (status === 403) return new LabFailure("Sandbox permission", "Vercel denied Sandbox creation. Verify that this project's deployment is authorized to create sandboxes.");
  if (status === 400 || status === 422) return new LabFailure("Sandbox configuration", "Vercel rejected the Sandbox configuration. Review the deployment runtime logs and Sandbox project settings.");
  return new LabFailure("Sandbox creation", "Vercel Sandbox could not be created. Check the project's runtime logs and Sandbox availability.");
}
