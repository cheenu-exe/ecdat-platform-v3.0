# Remediation Lab: deployment and verification
1. Apply `drizzle/postgres/0001_remediation_lab.sql` in Supabase SQL Editor.
2. Verify the existing `DATABASE_URL` and `ADMIN_EMAIL` (the verified Google sign-in email) are configured on the server.
3. Verify the Vercel project has access to Vercel Sandbox and OIDC is enabled. Review Sandbox quotas in the dashboard; execution is not guaranteed free.
4. Set `ECDAT_LAB_ENABLED=true` in Vercel Production and redeploy. Never expose provider tokens in VITE variables.
5. Sign in as the administrator, scan an authorized public GitHub repository, select a quantum-vulnerable source finding and follow the eight stages.

Each execution uses a fresh disposable Sandbox pinned to the original commit. Patch approval is recorded; the same change is replayed for build and rescan. No pushes, deployments, app secrets or workspace credentials are injected. Only public npm registry dependency installation with lifecycle scripts disabled is allowed; network is denied for builds and tests. Up to 30 saved job drafts and 24 execution attempts per administrator in a rolling 24-hour window, one concurrent action, fourteen attempts per job; creating a draft is not execution. Clone, recommend, patch, build and rescan count even if they fail or time out; strategy approval and comparison are local and do not consume the daily execution allowance. Existing jobs remain resumable subject to the execution and per-job limits. Daily execution accounting begins with this quota-policy release (no database migration required); Vercel provider limits still apply; each sandbox is capped at three minutes. Supported build validation is currently a root npm project with a lockfile, explicit build and test scripts, and no custom npm registry. Other projects may be inspected and patched but validation is unverified. A bounded static scan plus successful exit codes is never cryptographic certification, and project-provided tests may be incomplete. The app reports incomplete coverage rather than claiming a successful security reduction.

## Remediation decision flow

1. **PQC Guidance** derives the migration posture from the observed cryptographic role (for example, ML-KEM for key establishment or ML-DSA for signatures). It does not generate source patches.
2. **Migration Planner** must contain the finding with status **In Progress** before a lab job can start. The planner's candidate is carried into the lab as the proposed strategy.
3. **Strategy approval** is a separate human gate inside the lab. Approving the strategy authorizes proposal generation only; it does not authorize a source edit.
4. **Deterministic transformation first.** The rule engine applies only narrowly supported, unique source patterns. Unsupported or ambiguous cases fall back to Gemini for a proposal. AI output is never applied automatically.
5. **Patch approval** is a second explicit human gate for the exact before/after fragment.
6. **Build, tests, and rescan** run against the isolated patched copy. The final verdict is based on actual exit codes, equal scan scope, and before/after findings. Incomplete or unvalidated results remain inconclusive.

The initial deterministic catalog is intentionally narrow (currently supported SHA-1 hash-agility source patterns). It is not a PQC primitive replacement. RSA/ECDH and signature migrations generally require protocol, provider, and peer compatibility work; absent a safe deterministic rule, Gemini can propose a change for review, but the system does not claim that proposal is correct or PQC-compliant.

## Troubleshooting the clone stage

The lab explicitly fetches the saved Git SHA from public GitHub, disables network access, checks out the fetched commit, and verifies HEAD before any analysis. A failed request reports whether Sandbox authentication, permission, quotas, initialization, fetch, isolation, checkout, source reading, or baseline reproduction failed. No raw provider credentials are exposed. You can retry the same existing job; the revised execution pipeline grants old pre-migration jobs a fresh bounded attempt budget once. If the finding is not marked In Progress, use the lab's Migration Planner action before retrying. Gemini is optional, only called when no deterministic rule matches and the operator opts in.

## Automatic finding plans

The scan detail API derives a plan for each retained finding. A finding with actionable guidance defaults to Planned (an unapproved draft), even for an old saved scan with no recommendation row. Persisted user statuses override these defaults; Remove returns a finding to Discovered, and Reset assessment statuses restores generated defaults. Findings without a justified replacement receive a review or monitoring strategy rather than an invented migration. The Generated finding plans panel exposes the observed source, candidate, implementation sequence and verification gates. Starting planning marks an actionable item In Progress; the lab uses the same strategy but still requires independent strategy and exact-patch approval. No database migration or model request is needed for plan generation.

### Proposal modes (no AI key required)

After strategy approval, the lab checks the saved source against supported rules. The Java RSA signature-helper rule recognizes exactly one adjacent key generator and signer with the expected JCA calls, and proposes the planner's ML-DSA-65 branch using JDK 24+; this is a pure signature prototype, not a hybrid or production cutover. Unsupported or ambiguous source layouts use an exact-fragment manual proposal editor unless the operator explicitly opts into available AI. The same patch policy and separate exact-patch approval protect all three modes. A plan alone is not an executable source transformation, and a successful static rescan does not certify compatibility. Java build/test support and the actual target runtime remain unverified.
