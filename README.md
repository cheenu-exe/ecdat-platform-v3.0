# ECDAT — Enterprise Cryptographic Discovery & Analysis Tool

ECDAT is a web-based cryptographic discovery and post-quantum migration planning platform. It helps security and platform teams build an evidence-backed view of cryptographic usage, understand classical and quantum-related exposure, explore dependencies, and prioritize migration work.

**Live application:** https://ecdat-platform-v3-0.vercel.app  
**Source repository:** https://github.com/cheenu-exe/ecdat-platform-v3.0

> **Project status:** ECDAT combines seeded assessment scenarios with bounded, read-only static analysis of public GitHub repositories. Findings are indicators for engineering review—not proof of runtime use, exploitability, compliance, or production security.

---

## Contents

- [What ECDAT does](#what-ecdat-does)
- [Main workflows](#main-workflows)
- [How repository analysis works](#how-repository-analysis-works)
- [Architecture](#architecture)
- [Technology stack](#technology-stack)
- [Repository layout](#repository-layout)
- [Prerequisites](#prerequisites)
- [Local development](#local-development)
- [Environment configuration](#environment-configuration)
- [Supabase and Google authentication](#supabase-and-google-authentication)
- [Database setup](#database-setup)
- [Deployment](#deployment)
- [Tests and quality checks](#tests-and-quality-checks)
- [Security and data handling](#security-and-data-handling)
- [Known limitations](#known-limitations)
- [Contributing](#contributing)
- [License](#license)

## What ECDAT does

Organizations need to understand where cryptography is used before they can plan a transition to post-quantum cryptography (PQC). ECDAT brings discovery evidence and migration-planning views into one workspace.

The application is designed around four questions:

1. **Discover:** Which cryptographic algorithms, libraries, and related assets are visible in the supplied repository or assessment scenario?
2. **Assess:** Which observations may be quantum-vulnerable or present classical risk, and what assumptions influence their priority?
3. **Understand dependencies:** Which services, libraries, algorithms, and assets are connected in the observed relationship model?
4. **Plan:** Which findings should be reviewed first, what PQC or hybrid options may be considered, and how might migration work be sequenced?

## Main workflows

### 1. Command Center

The Command Center is the workspace entry point. It supports seeded scenario assessments and repository intake, and presents a consolidated view of the active assessment.

Seeded scenarios currently include:

- Python web application
- Java enterprise service
- Container microservices
- Compliance-heavy system

Seeded scenarios are illustrative datasets. They are useful for exploring the product without supplying a repository, but they must not be presented as results from a real environment.

### 2. Public GitHub repository analysis

Submit a public GitHub repository URL to start a read-only static analysis. ECDAT retrieves a bounded selection of repository files, applies deterministic pattern and manifest rules, and converts observations into findings and related planning data.

The scanner does not clone and execute the target project, install its dependencies, or change repository contents.

### 3. Cryptographic inventory (CBOM)

The inventory view presents findings associated with the active scan. It supports search, filtering, sorting, pagination, and finding-level inspection. Filters include risk, quantum classification, HNDL qualification, library, and confidence.

### 4. Dependency graph

The graph view visualizes relationships derived from scan evidence. Users can search and filter the graph, select nodes, expand observed neighbors, inspect connected evidence, and explore illustrative dependency reach or blast-radius paths.

Graph reachability is computed from the recorded relationship model. It is not a live network topology measurement or an exploit simulation.

### 5. Risk assessment and planning assumptions

ECDAT evaluates findings using configured data-lifetime, migration-duration, and CRQC-horizon inputs. The implementation includes a Mosca-style margin:

`data lifetime + migration time − CRQC planning horizon`

The resulting risk bands are planning classifications based on the supplied or default assumptions. They are not predictions of when a cryptographically relevant quantum computer will exist.

Potential Harvest Now, Decrypt Later (HNDL) exposure is flagged when the finding is quantum-vulnerable, the data sensitivity is classified as Confidential/Secret/Top secret, and the data lifetime meets or exceeds the configured horizon.

### 6. Migration roadmap and PQC readiness

The migration and PQC views organize findings into priority groups, show candidate replacement approaches, outline indicative migration waves, and expose planning context such as compatibility, effort, and latency considerations.

Candidate algorithms and hybrid approaches are guidance for evaluation. They are not automatic replacements and must be validated against protocol support, platform constraints, interoperability, performance, and applicable standards.

### 7. Remediation queue and lab

The remediation queue ranks findings for review and opens a staged remediation workspace. The lab is a guided workflow for reviewing evidence, considering a plan, recording review/approval steps, and viewing validation and verification stages.

**Important:** The current remediation lab includes browser-local demonstration behavior. It does not patch source repositories, deploy changes, rotate keys, change certificates, or verify a production environment.

### 8. Reports and exports

The reporting workflow builds evidence-oriented summaries and exports a CycloneDX 1.6-oriented CBOM JSON document, plus HTML executive assessment content. Export contents are based on the active saved scan or a seeded preview, depending on the workspace state.

### 9. AI Crypto Analyst

The protected Copilot endpoint sends a bounded summary of the active scan—findings, relationships, recommendations, and assumptions—to the configured LLM integration. Its response is constrained to the supplied scan context and may identify a relevant finding.

AI output is an aid to triage. Verify every technical statement against the underlying evidence and source system.

---

## How repository analysis works

The repository scanner is deterministic static analysis. It uses source-pattern rules, dependency-manifest rules, and supported configuration-file indicators. It does not perform full program analysis.

### Source files and formats

The scanner has source-extension support for:

- JavaScript and TypeScript: `.js`, `.jsx`, `.mjs`, `.cjs`, `.ts`, `.tsx`
- Python: `.py`
- Java: `.java`
- Go: `.go`
- C and C++: `.c`, `.h`, `.cpp`, `.hpp`
- Rust: `.rs`

It also recognizes selected dependency and configuration files, including:

- Python: `requirements.txt`, `Pipfile`, `pyproject.toml`, `setup.cfg`
- JavaScript: `package.json`, `package-lock.json`, `yarn.lock`, `pnpm-lock.yaml`
- Java: `pom.xml`, `build.gradle`, `build.gradle.kts`
- Go: `go.mod`, `go.sum`
- Rust: `Cargo.toml`
- Container and infrastructure: `Dockerfile`, `docker-compose.yml`, `docker-compose.yaml`
- Selected server and application configuration: `.env`, `.env.example`, `nginx.conf`, `httpd.conf`, `.htaccess`, `application.yml`, `application.yaml`, `application.properties`

The exact rules evolve with the scanner implementation. A supported file extension does not mean every cryptographic API or configuration syntax in that language is recognized.

### Current safety and coverage bounds

The scanner enforces these limits in code:

| Limit | Current value |
|---|---:|
| Maximum files considered | 40 |
| Maximum bytes per file | 120,000 |
| Maximum aggregate file content | 600,000 bytes |
| Maximum downloaded archive | 3,000,000 bytes |
| Excluded path segments | `.git`, `node_modules`, `vendor`, `dist`, `build`, `coverage` |

Because the scan is bounded, a repository may be only partially inspected. ECDAT records scan coverage information and skipped-file counts; review those before interpreting a clean or low-finding result.

### Interpretation

- A pattern match means a source or configuration indicator was observed.
- A dependency declaration means a package is declared, not necessarily imported or used at runtime.
- A wrapper-library match may not reveal the actual algorithm, key size, parameters, or runtime behavior.
- Absence of a match does not prove that a repository contains no cryptography.
- Findings, confidence, risk, HNDL status, effort, and readiness depend on heuristics and planning assumptions and require owner validation.

---

## Architecture

ECDAT is a TypeScript application with a React/Vite client, an Express/tRPC server, and PostgreSQL persistence through Drizzle ORM.

```text
Browser
  |
  | React + TypeScript / Wouter / TanStack Query
  | Supabase Auth session (PKCE)
  v
Vite client
  |
  | tRPC requests with Supabase access token
  v
Express + tRPC server
  |-- Auth context
  |     |-- Supabase Auth getUser() token verification
  |     |-- Internal user profile lookup/upsert
  |
  |-- ECDAT services
  |     |-- Seeded scenario generation
  |     |-- Public GitHub static repository scanner
  |     |-- Risk and HNDL evaluation
  |     |-- Relationship graph and migration waves
  |     |-- CBOM / HTML export
  |     |-- Scan-grounded AI Copilot
  |
  v
Drizzle ORM
  |
  v
Supabase-hosted PostgreSQL
  |-- users
  |-- ecdatScans
  |-- ecdatFindings
  |-- ecdatAssumptions
  |-- ecdatRecommendations
  |-- ecdatRelationships
  |-- ecdatMigrationWaves
```

### Authentication and authorization

- Supabase Auth handles Google sign-in.
- The client uses the Supabase JavaScript SDK with PKCE and persistent browser sessions.
- The client sends its Supabase access token in the tRPC Authorization header.
- The server verifies the token using Supabase Auth `getUser()`.
- A verified identity is mapped to an internal `users` row by Supabase Auth UUID (`openId`).
- Protected tRPC procedures require a verified internal user.
- The optional `ADMIN_EMAIL` setting grants the `admin` role to the matching confirmed email address.

The server uses a private PostgreSQL connection for application persistence. The Supabase publishable key is intended for browser use; database credentials and secret keys must remain server-side.

### Data ownership

Saved scans are associated with an internal user ID. Server-side scan queries scope access by the authenticated user. The database schema enables Row Level Security on the application tables; the current application accesses these tables through its server-side database connection.

Some UI planning state is browser-local rather than shared database state. In particular, migration-plan status and remediation-lab demonstration interactions should not be assumed to synchronize across users or devices.

---

## Technology stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite 7 |
| Routing | Wouter |
| UI | Tailwind CSS 4, Radix UI, Lucide |
| Charts | Recharts |
| Data fetching | TanStack Query, tRPC 11 |
| Backend | Node.js, Express 4, tRPC 11 |
| Validation | Zod |
| Database | Supabase PostgreSQL, Drizzle ORM, postgres.js |
| Authentication | Supabase Auth, `@supabase/supabase-js`, PKCE |
| Repository archive handling | `fflate` |
| Identifiers | `nanoid` |
| Testing | Vitest |
| Deployment | Vercel |

---

## Repository layout

```text
.
├── api/                       # Vercel tRPC API entry
├── client/
│   ├── src/
│   │   ├── components/        # Dashboard, charts, inventory, graph and UI components
│   │   ├── contexts/          # Theme context
│   │   ├── hooks/             # Active scan and UI hooks
│   │   ├── lab/               # Remediation lab workflow
│   │   ├── lib/               # Client-side models, calculations and utilities
│   │   └── pages/             # Main application pages
│   └── *.html                 # Standalone lab/queue entry documents
├── docs/                      # Setup and authentication documentation
├── drizzle/
│   ├── schema.ts              # PostgreSQL schema and Drizzle types
│   └── postgres/              # Initial Supabase PostgreSQL migration
├── server/
│   ├── _core/                 # Express, auth context, tRPC and integrations
│   ├── scanners/              # Public GitHub repository scanner
│   ├── ecdat.ts               # Scan orchestration and persistence
│   ├── ecdatSeed.ts           # Seeded scenarios and recommendations
│   ├── ecdatRisk.ts           # Risk and HNDL calculations
│   ├── ecdatGraph.ts          # Dependency reach and migration-wave helpers
│   ├── ecdatExport.ts         # CBOM and HTML export generation
│   └── routers.ts             # tRPC API procedures
├── shared/                    # Shared types and repository outcome classification
├── drizzle.config.ts
├── package.json
├── vercel.json
├── vite.config.ts
└── vitest.config.ts
```

---

## Prerequisites

- Node.js **22 or newer**
- pnpm (the repository declares pnpm as its package manager)
- A Supabase project with PostgreSQL and Google Auth configured
- A Google OAuth web client configured for the Supabase Auth callback
- Git, for cloning the repository

## Local development

### 1. Clone and install

```bash
git clone https://github.com/cheenu-exe/ecdat-platform-v3.0.git
cd ecdat-platform-v3.0

corepack enable
pnpm install
```

### 2. Configure environment variables

Copy the example file:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Fill in the required values described in [Environment configuration](#environment-configuration). Never commit the populated `.env` file.

### 3. Apply the database schema

Follow [Database setup](#database-setup) and apply the PostgreSQL migration to your Supabase project before starting the application.

### 4. Start the development server

```bash
pnpm dev
```

The development script starts the TypeScript server in watch mode. The Vite integration serves the client during development. Use the URL printed in the terminal.

### 5. Build and run production locally

```bash
pnpm build
pnpm start
```

The build script creates the Vite client build and bundles the server entry. The production server expects the environment variables to be configured.

---

## Environment configuration

The repository's `.env.example` contains the core variables below. Configure them in your local `.env` and in the Vercel project settings as appropriate.

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL transaction-pooler connection URI for server-side Drizzle access. |
| `SUPABASE_URL` | Yes | Supabase project URL used by the server to verify access tokens. |
| `SUPABASE_PUBLISHABLE_KEY` | Yes | Supabase publishable key used by the server Auth client. |
| `VITE_SUPABASE_URL` | Yes | Same Supabase project URL exposed to the Vite client. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Yes | Same publishable key exposed to the Vite client. |
| `ADMIN_EMAIL` | Optional | Confirmed email address to receive the internal admin role. |
| `BUILT_IN_FORGE_API_URL` | Optional | Existing Forge integration URL used by storage helpers. |
| `BUILT_IN_FORGE_API_KEY` | Optional | Server-side credential for the Forge storage integration. |

For Supabase PostgreSQL, use the **transaction pooler** URI (typically port `6543`) as documented in [docs/supabase-auth.md](docs/supabase-auth.md). URL-encode special characters in the database password.

The application does not require a Supabase secret/service-role key for the documented authentication flow. Do not add one to a `VITE_*` variable.

---

## Supabase and Google authentication

1. Create or select the Supabase project.
2. In Google Cloud, create an OAuth 2.0 **Web application** client.
3. Set the Google OAuth authorized redirect URI to the Supabase callback URL:

   ```text
   https://<PROJECT_REF>.supabase.co/auth/v1/callback
   ```

4. In Supabase Authentication → Sign In / Providers, enable Google and enter the Google Client ID and Client Secret.
5. In Supabase Authentication → URL Configuration, set the deployed ECDAT origin as the Site URL and add the local and production callback destinations to the Redirect URLs allowlist.
6. Set the five required Supabase/database environment variables in the local environment and Vercel.
7. Redeploy after changing Vercel environment variables.

The Google Client Secret belongs in Supabase's Google provider configuration. It must not be placed in frontend source code or committed to Git.

For the full project-specific walkthrough, see [docs/supabase-auth.md](docs/supabase-auth.md).

---

## Database setup

The Drizzle schema is defined in `drizzle/schema.ts`. The checked-in initial PostgreSQL migration for Supabase is:

`drizzle/postgres/0000_initial_supabase.sql`

It creates the following application tables:

- `users`
- `ecdatScans`
- `ecdatFindings`
- `ecdatAssumptions`
- `ecdatRecommendations`
- `ecdatRelationships`
- `ecdatMigrationWaves`

It also defines the application enums and enables Row Level Security on the application tables.

### Apply to a new Supabase project

1. Open the Supabase project SQL Editor.
2. Review `drizzle/postgres/0000_initial_supabase.sql`.
3. Run the migration once against the intended project.
4. Verify that all seven tables exist in the `public` schema.
5. Configure `DATABASE_URL` using that same project's transaction pooler.

Do not blindly rerun the initial migration against a database that already contains application tables. Review the current schema and migration history first. The initial migration is not a data migration from a different database engine or an older ECDAT deployment.

---

## Deployment

The repository includes a Vercel configuration in `vercel.json`.

### Vercel deployment

1. Import `cheenu-exe/ecdat-platform-v3.0` into Vercel.
2. Configure the project for the repository's Vite application.
3. Add the required environment variables for the Production environment (and Preview if needed).
4. Confirm the Supabase Google provider and redirect URL allowlist include the deployed domain.
5. Deploy and test sign-in, a seeded assessment, repository analysis, saved scan history, and exports.

The Vercel configuration builds the Vite frontend and the API bundle. It also rewrites client-side routes to `index.html` and routes tRPC requests to the API handler.

After changing environment variables, trigger a new deployment so the build and serverless functions receive the updated configuration.

---

## Tests and quality checks

Run the repository's configured checks:

```bash
# TypeScript type-check
pnpm check

# Automated tests
pnpm test

# Production build
pnpm build
```

The repository includes Vitest coverage for authentication context, logout and workspace access, repository scanning, scan persistence, exports, risk/graph utilities, migration planning, and client-side evidence models.

A passing unit-test suite does not replace end-to-end testing against a real Supabase project and a representative public repository.

---

## Security and data handling

- Keep `.env`, database passwords, Google OAuth client secrets, and server integration keys out of Git.
- Only the Supabase publishable key belongs in the browser environment.
- Keep `DATABASE_URL` server-side; never prefix it with `VITE_`.
- Use public repositories only with the current repository-analysis workflow.
- Repository analysis is read-only and bounded. It does not execute repository code.
- Treat source content and repository metadata as untrusted input.
- Do not use seeded demo data as evidence about a real organization's infrastructure.
- Validate findings with system owners, runtime configuration, deployed versions, and operational evidence before making remediation decisions.
- Review access control and RLS policies before adding direct browser-to-database access.

## Known limitations

1. **Static analysis is not runtime discovery.** ECDAT does not prove that a matched API is executed in production.
2. **Coverage is bounded.** The scanner inspects a limited number and size of files and excludes common generated/dependency directories.
3. **Pattern matching can miss or over-report.** Dynamic code, wrappers, custom abstractions, generated code, and unsupported formats can reduce accuracy.
4. **Dependency declarations are not proof of use.** A package can be declared but unused, or used indirectly in ways the scanner cannot infer.
5. **Risk and readiness are assumption-dependent.** The CRQC horizon, data lifetime, migration time, confidence, and effort values require organization-specific validation.
6. **PQC recommendations are planning guidance.** Compatibility and performance must be tested with actual protocols, clients, libraries, and infrastructure.
7. **Remediation is not automated.** The current lab is a guided planning/demo workflow and does not change scanned systems.
8. **Some planning state is browser-local.** Migration plan tracking and demonstration interactions may not be shared across browsers or accounts.
9. **AI responses are contextual assistance.** They are generated from a limited scan summary and must be checked against original evidence.

## Contributing

Contributions should preserve the distinction between observed evidence, derived classifications, estimates, and recommendations.

Before opening a pull request:

1. Add or update tests for behavior changes.
2. Run `pnpm check`, `pnpm test`, and `pnpm build`.
3. Document new scanner rules and their limitations.
4. Avoid including real secrets, credentials, private source code, or sensitive scan data in fixtures and screenshots.

## License

The `package.json` metadata declares `MIT`. A standalone `LICENSE` file was not present in the repository tree when this README was prepared; add one if you intend to distribute the project under MIT terms.
