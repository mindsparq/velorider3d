# Security Review (for what you build and what you analyze)

Patterns adapted from `trailofbits/skills` (differential-review, insecure-defaults, variant-analysis, fp-check,
supply-chain-risk-auditor), the original MINDSparQ cybersecurity playbooks, and REA's `audit_release_exposure`.

## Differential review (every PR or diff)
1. Scope the diff. Use `git blame` and history for context. Has a previously fixed bug come back?
2. Blast radius: count the callers of changed functions. Are the changed paths covered by tests?
3. Risk triggers: auth, crypto, deserialization, file paths, shell or exec, SQL, HTML injection, IPC (Electron
   `contextIsolation`, `nodeIntegration`, preload exposure), permissions.
4. Output a Markdown report: findings with severity, evidence (file:line), and fixes.

## Insecure defaults (fail-open hunt)
Hardcoded secrets · debug or dev flags in release · permissive CORS (`*` with credentials) · weak crypto (MD5/SHA1
for passwords, ECB, static IVs) · default credentials · world-readable files · disabled TLS verification ·
Electron fuses left open (`RunAsNode`, `EnableNodeCliInspectArguments`) — check with REA `inspect_electron_fuses`.

## Variant analysis
After one bug: understand the root cause → write an exact pattern (grep, Semgrep, CodeQL) → generalize one element at a time
→ triage candidates → fix the whole class.

## False-positive check
Before reporting, confirm the path is reachable, the input is attacker-controlled, and no sanitizer or guard applies. Label it Observed or Inferred.

## Supply chain
Lockfiles committed, `npm audit` / `pip-audit` / `osv-scanner`, check unpublished or typosquat packages, pin GitHub
Actions by SHA, minimal dependencies (Karpathy: simplicity first).

## Release exposure (your own shipped app)
`rea audit-release-exposure <app>` checks for source maps, debug symbols, embedded credentials markers, open fuses, and so on.
Unknown and unassessed checks stay in the report. A clean report does not prove the app is secure.

## Web baseline for the better-than-original build
CSP, HTTPS-only + HSTS, `SameSite` cookies, input validation at the boundary, output encoding, rate limits,
OWASP ASVS L1 as the floor, secrets in env or a keychain (never in the repo), least-privilege tokens.
