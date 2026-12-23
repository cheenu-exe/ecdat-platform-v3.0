# ECDAT
### Enterprise Cryptographic Discovery & Analysis Tool

**Discover cryptography. Understand exposure. Plan the transition to post-quantum security.**

ECDAT is a cryptographic discovery and assessment platform designed to help teams identify cryptographic assets, understand potential risks, explore dependencies, and build a structured migration roadmap toward post-quantum cryptography (PQC).

**Live application:** https://ecdat-platform-v3-0.vercel.app

---

## Overview

Cryptography is often distributed across application code, dependencies, services, and infrastructure. Before an organization can modernize its cryptographic systems, it needs visibility into what is present, where it may be used, and which components should be reviewed first.

ECDAT brings discovery, assessment, dependency exploration, and migration planning into one workspace.

## Key capabilities

### Cryptographic discovery
Analyze a public GitHub repository to identify cryptographic indicators in supported source files, dependency manifests, and configuration files. Explore detected algorithms, libraries, and related assets in a consolidated inventory.

### Cryptographic Bill of Materials (CBOM)
Review discovered cryptographic components in an organized inventory. Search, filter, and inspect findings with supporting evidence and assessment context.

### Risk assessment
Prioritize observations using risk classifications and configurable planning assumptions, including data lifetime, migration duration, and the anticipated quantum-threat planning horizon.

### Harvest Now, Decrypt Later (HNDL) assessment
Highlight potentially sensitive information that could remain valuable long enough to warrant consideration of future cryptographic threats.

### Dependency graph
Explore relationships between discovered assets, libraries, algorithms, and components. Use the graph to understand observed dependencies and identify areas that may deserve closer investigation.

### Post-quantum readiness
Review potential quantum-vulnerable findings and assess candidate post-quantum or hybrid approaches as part of a migration strategy.

### Migration roadmap
Organize findings into priority groups and indicative migration waves. Use the roadmap to structure investigation, planning, and implementation work.

### Remediation workspace
Review findings through a guided remediation workflow, record decisions, and organize follow-up actions.

### Reports and evidence exports
Generate assessment summaries and export CBOM-oriented results for further review and documentation.

### AI Crypto Analyst
Use an AI-assisted analysis experience to explore findings, relationships, recommendations, and assessment assumptions from the active workspace.

---

## Demo repository

Use the intentionally vulnerable test repository below to evaluate ECDAT's cryptographic discovery and assessment workflow. It contains sample implementations and dependency/configuration indicators designed to exercise the scanner.

**Demo test repository:** https://github.com/cheenu-exe/crypto-vulnerable-test

To try it:
1. Open the live ECDAT application.
2. Copy the demo repository URL above.
3. Submit the URL in the repository scan workflow.
4. Review the detected assets, findings, risk assessment, and migration views.

**Important:** The demo repository is deliberately vulnerable and exists only for scanner testing. Do not deploy or reuse its code in production.

---

## How it works

1. **Start an assessment** — choose an example scenario or submit a public GitHub repository.
2. **Discover cryptographic indicators** — review the assets and evidence identified during analysis.
3. **Assess exposure** — examine risk classifications, quantum-vulnerability indicators, and HNDL considerations.
4. **Explore dependencies** — use the relationship graph to understand connections between discovered components.
5. **Plan migration** — review candidate approaches, prioritize findings, and organize migration waves.
6. **Report progress** — produce assessment summaries and export findings for further review.

---

## Supported repository analysis

ECDAT currently recognizes cryptographic indicators across selected files in:

| Language | File types |
|---|---|
| JavaScript / TypeScript | `.js`, `.jsx`, `.mjs`, `.cjs`, `.ts`, `.tsx` |
| Python | `.py` |
| Java | `.java` |
| Go | `.go` |
| C / C++ | `.c`, `.h`, `.cpp`, `.hpp` |
| Rust | `.rs` |

It also inspects selected dependency manifests and configuration files, such as package manifests, build files, container definitions, and application configuration.

Coverage depends on the files and patterns recognized by the current analyzer.

---

## Understanding the results

ECDAT is designed to support investigation and planning. Its results should be interpreted with the following distinctions in mind:

- A detected pattern is an indicator that requires validation, not proof of active runtime use.
- A declared dependency may not be used by the application.
- Static repository analysis cannot establish the complete cryptographic behavior of a running system.
- A finding-free scan does not prove that an application is free of cryptography or cryptographic risk.
- Risk levels, HNDL indicators, readiness scores, and migration estimates depend on assumptions and available evidence.
- Suggested post-quantum approaches require engineering validation for compatibility, interoperability, performance, and applicable standards.

ECDAT does not claim to certify compliance, guarantee security, or automatically remediate production systems.

---

## Example assessment scenarios

ECDAT includes illustrative scenarios to help explore its assessment workflows:

- Python web application
- Java enterprise service
- Container microservices
- Compliance-heavy system

Example scenarios are demonstration data. They should not be treated as findings from a real organization.

---

## Project goals

ECDAT aims to make cryptographic modernization more structured and evidence-oriented by helping teams:

- Build visibility into cryptographic assets.
- Identify components that may need further security review.
- Understand relationships and potential areas of impact.
- Evaluate post-quantum migration considerations.
- Prioritize work through actionable assessment views.
- Communicate findings through clear reports and exports.

---

## Current scope

ECDAT is an evolving project. Repository analysis is currently static and bounded; it does not execute submitted code or perform live infrastructure discovery. The remediation experience supports guided review and planning rather than automatically changing source code, certificates, keys, or deployed systems.

---

## Feedback and contributions

Feedback, bug reports, and ideas for improving cryptographic discovery and migration planning are welcome.

**Repository:** https://github.com/cheenu-exe/ecdat-platform-v3.0

---

## License

See the repository's license information for applicable usage and distribution terms.
