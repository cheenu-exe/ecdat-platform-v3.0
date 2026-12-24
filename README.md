<div align="center">

<img src="client/public/brand/ecdat-mark.webp" alt="ECDAT logo" width="112" />

# ECDAT
### Enterprise Cryptographic Discovery & Analysis Tool

**Discover cryptography. Understand exposure. Prepare for the post-quantum transition.**

A cryptographic discovery and assessment platform that helps teams identify cryptographic assets, understand potential exposure, explore dependencies, and plan a migration toward post-quantum cryptography (PQC).

[**Launch ECDAT**](https://ecdat-platform-v3-0.vercel.app) · [**Try the Demo Repository**](https://github.com/cheenu-exe/crypto-vulnerable-test) · [**View Source**](https://github.com/cheenu-exe/ecdat-platform-v3.0)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

</div>

---

## Why ECDAT?

Cryptography is spread across source code, dependencies, and configuration files. That makes it difficult to answer basic but important questions:

- Which cryptographic algorithms and libraries are present?
- Where are potentially quantum-vulnerable components used?
- Which findings deserve attention first?
- What could be affected by a cryptographic change?
- How can a post-quantum migration be planned?

ECDAT brings these questions into one assessment workflow.

## Explore the platform

| Capability | What it helps you do |
|---|---|
| **Cryptographic Discovery** | Identify cryptographic indicators in source files, dependencies, and configuration. |
| **Cryptographic Bill of Materials (CBOM)** | Review detected algorithms, libraries, and assets in a structured inventory. |
| **Risk Assessment** | Prioritize findings using risk classifications and planning assumptions. |
| **HNDL Assessment** | Highlight data that may remain sensitive long enough to warrant future-threat consideration. |
| **Dependency Graph** | Explore relationships between cryptographic assets, libraries, and components. |
| **Post-Quantum Readiness** | Review potential quantum-vulnerable findings and candidate post-quantum or hybrid approaches. |
| **Migration Roadmap** | Organize findings into priorities and indicative migration waves. |
| **Remediation Workspace** | Review findings, record decisions, and organize follow-up actions. |
| **Reports & Exports** | Generate assessment summaries and export CBOM-oriented results. |
| **AI Crypto Analyst** | Explore findings, relationships, recommendations, and assessment assumptions with AI assistance. |

## See it in action

<div align="center">

### Start with a repository

Submit a public GitHub repository and let ECDAT inspect supported source files, dependency manifests, and configuration files for cryptographic indicators.

**[Open the live application →](https://ecdat-platform-v3-0.vercel.app)**

</div>

### Try the intentionally vulnerable demo

The companion test repository contains deliberately vulnerable cryptographic examples and dependency/configuration indicators designed to exercise ECDAT's scanner.

<div align="center">

[**Open crypto-vulnerable-test →**](https://github.com/cheenu-exe/crypto-vulnerable-test)

</div>

**Quick demo**

1. Open the [ECDAT application](https://ecdat-platform-v3-0.vercel.app).
2. Copy the URL of the [demo test repository](https://github.com/cheenu-exe/crypto-vulnerable-test).
3. Submit the repository URL in the scan workflow.
4. Review the discovered assets, findings, risk assessment, and migration views.

> [!WARNING]
> The demo repository is intentionally vulnerable and exists only for testing ECDAT. Do not deploy, reuse, or treat its code as production-ready.

## How it works

```mermaid
flowchart LR
    A[Scan repository] --> B[Discover & assess]
    B --> C[Explore dependencies]
    C --> D[Plan migration]
    D --> E[Export report]
```

## Supported analysis

ECDAT currently recognizes cryptographic indicators across selected files in the following languages:

| Language | File types |
|---|---|
| JavaScript / TypeScript | `.js`, `.jsx`, `.mjs`, `.cjs`, `.ts`, `.tsx` |
| Python | `.py` |
| Java | `.java` |
| Go | `.go` |
| C / C++ | `.c`, `.h`, `.cpp`, `.hpp` |
| Rust | `.rs` |

It also inspects selected dependency manifests and configuration files, including package manifests, build files, container definitions, and application configuration.

Coverage depends on the files and patterns recognized by the current analyzer.

## Understanding the results

ECDAT is intended to support investigation and planning. Keep these limitations in mind:

- A detected pattern is an indicator that requires validation, not proof of active runtime use.
- A declared dependency may not be used by the application.
- Static repository analysis cannot establish the complete cryptographic behavior of a running system.
- A finding-free scan does not prove that an application is free of cryptography or cryptographic risk.
- Risk levels, HNDL indicators, readiness scores, and migration estimates depend on assumptions and available evidence.
- Suggested post-quantum approaches require engineering validation for compatibility, interoperability, performance, and applicable standards.

ECDAT does not certify compliance, guarantee security, or automatically remediate production systems.

## Example assessment scenarios

Explore the assessment workflow with illustrative scenarios:

- Python web application
- Java enterprise service
- Container microservices
- Compliance-heavy system

These scenarios use demonstration data and should not be interpreted as findings from a real organization.

## Project direction

ECDAT aims to make cryptographic modernization more structured and evidence-oriented:

- Improve visibility into cryptographic assets.
- Identify components that may need further security review.
- Understand relationships and potential areas of impact.
- Evaluate post-quantum migration considerations.
- Prioritize work through actionable assessment views.
- Communicate findings through clear reports and exports.

## Feedback & contributions

Found a bug, have an idea, or want to improve cryptographic discovery and migration planning? Contributions and feedback are welcome.

- **Project repository:** [cheenu-exe/ecdat-platform-v3.0](https://github.com/cheenu-exe/ecdat-platform-v3.0)
- **Demo repository:** [cheenu-exe/crypto-vulnerable-test](https://github.com/cheenu-exe/crypto-vulnerable-test)
- **Live application:** [ecdat-platform-v3-0.vercel.app](https://ecdat-platform-v3-0.vercel.app)

## License

ECDAT is released under the [MIT License](LICENSE).

### Assessment integrity and migration planning
- A new account starts with no active assessment. A demonstration must be explicitly started and is labeled separately from a repository scan.
- Migration statuses are saved in the existing Supabase schema as namespaced, scan-owned metadata. Previously unscoped browser-only statuses are intentionally not imported because ownership cannot be established.
- Repository scans pin an immutable commit when the GitHub API is available. Archive fallback is explicitly incomplete. Limits still apply.
- Post-quantum readiness is a heuristic planning indicator, not an assurance or compliance score.
- Remediation review does not modify source. It can save a separate repository rescan and show whether the same static pattern was detected. It does not certify resolution.
- Configure the optional AI Analyst and Remediation Lab using the server-side `OPENROUTER_API_KEY` and optional `OPENROUTER_MODEL` variables. The default is `openrouter/free`. To avoid a single exhausted model route disabling both features, optionally set `OPENROUTER_FALLBACK_MODELS` to up to three comma-separated provider/model IDs enabled for your account. On model-specific rate limits or temporary model-route failures, OpenRouter tries the configured models in order; invalid credentials and insufficient credits are not retried against other models. This does not bypass OpenRouter account-wide free-tier quotas, which require waiting for reset or adding credits. Requests require structured output and deny provider data collection. Keep all OpenRouter settings server-side; never expose the API key in a `VITE_*` variable.
