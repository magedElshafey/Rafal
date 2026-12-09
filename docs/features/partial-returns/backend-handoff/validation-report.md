# Phase 09 validation and delivery checkpoint

Date: 9 December 2026. Scope: documentation, integration artifacts and targeted
handoff validation only. No Laravel implementation, frontend runtime/configuration
change, dependency change, broad QA rerun, deployment or Git publication.

## Pinned accepted implementation

| Repository | Branch / committed Phase 08 revision | Entry status |
| --- | --- | --- |
| Storefront | dev · `5beb4bbc86649c34448353eaeba00b328ab29943` | Clean |
| Dashboard | dev · `59f4f500be68c199ba7c2aef22547b19dbf6ca09` | Clean |

These commits contain the previously uncommitted Phase 08 changes. Historical QA
matrix statements about earlier HEADs/uncommitted work describe that run, not the
current Git checkpoint. Phase 09 has no new runtime test revision. The shared
seven-file simulator fingerprint is
`35558ac9518e1081f9447e3ffc9635a3e32c5b044b0d7c27387847866fab0028`.

Canonical LF-normalized UTF-8 SHA-256, required in **both** repositories:

- PR-REQ-0.1.0: `92F39314E44314EFCEDA8565D78B0D0D4A254C566205A422B1EB39217E8BB664`.
- PR-API-0.1.0-rc.2: `8C3C1F1369F398EE9D69C4E59ED04B27CF1F2F6C0EE257F6B8221E0DEA05291E`.

## Executed handoff checks

- Installed Postman CLI **1.73.0**; no tooling installation. Collection v2.1 JSON
  migrated into a temporary v3 directory for `postman collection lint ...
  --fail-severity warning`: **50 requests, zero errors/warnings**.
- `postman collection run ... -e PRIVATE-LOCAL-ENV.json -i "00 Local X2 lifecycle
  smoke (fresh online fixture)" --no-report-events --bail --timeout-request 15000`:
  **13 requests, 30 assertions passed**, 13 test scripts and four prerequest scripts,
  exit 0. One fresh loopback Storefront simulator, four distinct synthetic actors,
  X2 create/review/receipt/final refund/customer history. The private runtime
  environment was outside the repositories and removed afterwards. No login or
  cloud publication. CLI printed that cloud publishing credentials were absent;
  that message was not a request to publish or a failed local run.
- `node --test tests/partial-returns-calculator.test.mjs`: **10 passed**, zero
  failed/skipped. Rechecks the documented sequential, necklace, COD-fee, residual,
  allocation, zero-value and 150-versus-100 vectors without broad regression work.
- `node docs/features/partial-returns/backend-handoff/tools/validate.mjs` validates
  canonical hashes, all 25 operation IDs, 50 request method/paths, JSON/examples,
  request-script syntax, empty credentials, 43 AC/15 alternative rows, 18 decisions,
  Markdown paths/anchors and portable content checks. The same tool runs inside
  the exported package using its exact canonical snapshots.

The smoke does **not** execute every collection branch: E1–E4 binaries, G1 proof,
COD/S10, S7 unknown/failure, S8 zero closure, S9 and legacy/U1 mutations are reference
requests structurally validated here. Their prior Phase 08 evidence stays in the
QA matrix. No new provider/Laravel/browser/security acceptance is claimed.

## Open contract clarification blockers

[H-01 and H-02](decision-register.md#contract-clarification-blockers-new-findings-not-replacement-policy-ids)
are deliberately unresolved. H-01 is conflicting warehouse order-line completeness
wording versus the restricted implemented projection. H-02 is an invalid synthetic
S10 positive-IBAN example. They block the specified production contract/example
acceptance, not delivery of this documented handoff or unrelated backend work.
No canonical change, speculative frontend fix or owner approval was invented.

## Portable export and privacy

The ZIP is generated outside product source. Open its `START-HERE.md`, then
`backend-handoff/README.md`. The export preserves the same handoff relative layout.
Exact LF-normalized canonical snapshots are included as `canonical/requirements.txt`
and `canonical/api-contract.txt`, with the approved hashes. Root requirements.md
and api-contract.md are explicitly labelled **sharing views**: only attachment/
context links are redirected to included references; source bodies/policy remain.
The canonical snapshots themselves are never edited.

The Phase 08 matrix sharing copy removes workstation roots only and keeps test
results, limits, original checkpoint history and acceptance verdict. Historical
supporting documents have clearly labelled sharing views where external source
links are redirected. No sibling repository is required to read the package.

Original design artwork contains illustrative profile name/contact/avatar content
whose fictional status is not certified; original DOCX metadata/embedded media and
raw source-attachment directories are not needed for backend execution. They are
omitted from this share rather than silently redacted in source. Included
`references/README.md` identifies these omissions and the complete textual source
coverage. Canonical text plus the financial evidence suffice for implementation;
Product Owner visual approval still uses the originals retained in the repository.

No .env, auth fixture HTTP modules, browser traces/screenshots, raw Postman reports,
runtime tokens, populated environments, private attachments, logs, dependencies
or exported ZIP are added to product commits. Financial source evidence contains
no fixture credentials and is pinned in the export manifest. The package's
manifest lists content SHA-256 values; the ZIP hash is reported separately.

Final portable validation: **30 files**, including the manifest; **110 relative
links/anchors passed**, all 29 manifest payload hashes verified, and the exported
standalone financial tests passed **10/10**. Repository handoff validation passed
75 links/anchors. Final regenerated Postman CLI lint passed 50 requests with zero
errors/warnings. Export text was checked for workstation paths, literal fixture
credentials/Bearer tokens and non-placeholder email addresses; none were included.
The validator's literal credential-detection pattern is tooling, not a credential.
Canonical illustrative bank/customer examples remain explicitly synthetic evidence;
H-02's 24-character value has mod-97 remainder 44 and is not a valid positive fixture.

## Status and responsibilities

Local frontend delivery remains Phase 08 accepted, with 144 focused Storefront,
374 Returns/Orders and 12 shared HTTP passes and ten cross-app browser modes as
historical evidence. Broader historical debt remains Storefront 70 and Dashboard
three failures; Turbopack Node shim and Dashboard chunk warning remain. No broad
suite was rerun for documentation.

Backend owns schema/locking/auth/provider/storage/Odoo/notification implementation;
Frontend owns approved guest integration, real DTO compatibility and production
confirmation copy; QA owns staging/end-to-end/recovery and physical/accessibility
acceptance; Finance owns P-16/P-17, caps/tax/backfill/COD approval; Security owns
proof, banking, private evidence and retention; Product/Operations own pending
business policy and UX-01. [The register](decision-register.md) names exact owners
and evidence per decision. Production readiness remains incomplete.
