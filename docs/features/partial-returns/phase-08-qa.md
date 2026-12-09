# Phase 08 cross-application QA

This is the single Storefront-owned QA matrix, referenced by Dashboard. Final local verification checkpoint: 2026-12-09 (Africa/Cairo). **Phase 08 is accepted for the documented local simulator scope.** Physical-device/Product Owner approval and production acceptance remain outstanding. Historical phase evidence is not counted as a newly executed check.

## Identity and scope

- Storefront: `D:/personal-projects/Rafal`, `dev`, starting HEAD `780f94c855af9df5ea082f3453d79740a001bf56`, clean.
- Dashboard: `D:/personal-projects/rafal-dashboard`, `dev`, starting HEAD `526db6772b536a2349358b03ebbbfc056685ec30`, clean.
- No unrelated modifications existed at the start. No commits, pushes, merges, branch changes, installs or production operations are authorized/performed.
- Both canonical artifacts matched their approved LF-normalized SHA-256 in both repositories at entry. Requirements: `92F39314E44314EFCEDA8565D78B0D0D4A254C566205A422B1EB39217E8BB664`. RC.2: `8C3C1F1369F398EE9D69C4E59ED04B27CF1F2F6C0EE257F6B8221E0DEA05291E`.
- Final recheck matches the same hashes in both repositories. Simulator fingerprint: `35558ac9518e1081f9447e3ffc9635a3e32c5b044b0d7c27387847866fab0028`. Algorithm: SHA-256 of UTF-8, CRLF normalized to LF, concatenated with one LF in this order under `scripts/`: `storefront-mock.mjs`, `partial-returns/http.mjs`, `domain.mjs`, `projections.mjs`, `evidence.mjs`, `calculator.mjs`, `qa-fixtures.mjs` (last six under `partial-returns/`). The former six-file fingerprint is not directly comparable after adding the imported fixture module.
- Node 24.19.0 is invoked from the existing installation, prepending its directory to process-local PATH. No system configuration changes. Git status uses command-local `core.excludesFile=/dev/null` because the sandbox cannot read the global ignore file.

## Reproducible shared browser environment

From Storefront: `node tests/e2e/partial-returns-cross-app.mjs <case>`. Optional `RAFAL_DASHBOARD_ROOT` selects the existing sibling repository; `PLAYWRIGHT_EXECUTABLE_PATH` selects an already installed Chromium. `RAFAL_QA_ARTIFACTS` selects a local artifact directory (default OS temporary directory `rafal-phase08`).

Each invocation owns one fresh Storefront native simulator and starts Next Webpack and Vite against its exact same ephemeral loopback API base. Browser contexts isolate the customer, real-login manager, assigned warehouse and finance actors. Principal creation, review, receipt and refund commands use UI actions only; the runner's HTTP helper permits GET assertions only. The synthetic customer session uses the existing HttpOnly test-cookie convention. Browser external requests are denied. Only owned children are closed. No shared simulator is reset.

Default RF-10517 is unchanged. Startup-only `RAFAL_RETURN_QA_FIXTURE=necklace|fees` selects an isolated one-unit 150 SAR historical example. `necklace` has 25 shipping and total 175; `fees` adds 15 gift wrap and 10 COD fee, total 200. The existing tender/outcome settings select synthetic COD and payment outcomes. There is no new HTTP override/provisioning endpoint, calculator or ledger.

Screenshots/logs live outside product files. Protected bank dialogs and customer COD inputs are never captured by the new runner. No traces or raw HTTP/auth/bank payloads are exported.

## Mandatory scenario matrix

| Scenario | Result | Current-phase evidence / limit |
| --- | --- | --- |
| A: complete four-actor UI journey | Passed | R2 customer X3/Y2 submission and photo, real manager list/login/partial X3/Y1 decision and evidence preview, customer decision refresh, warehouse Expected Returns and X3 sellable/Y1 damaged with condition evidence, finance confirmation, customer settlement/history, Dashboard order summary. No principal HTTP mutations. |
| B: canonical sequential returns | Passed | One shared process: R1 162.00 / VAT 21.13; R2 378.00 / VAT 49.31; R3 135.00. Cumulative 675, paid 700, no fee refund, three retained records, full label and no remaining creation eligibility. One successful attempt per return. |
| C: financial examples and boundaries | Passed at browser/HTTP/component layers | Full browser necklace settles 175.00. Full browser COD fees settles 190.00 from 200.00 paid: shipping 25 plus gift wrap 15; COD 10 excluded. Focused staff browser covers used-unit exclusion, mixed receipt/shortage and all-excluded S8 closure. Calculator/HTTP/component tests prove zero-value nonexcluded blocking and the exact 150-versus-100 cap without clamping. Those last two denial cases were not separately browser-run. |
| D: payment/concurrency | Passed | Browser modes failed, unknown, processing, lost, replay and race. Failed → Received/customer processing → fresh UI confirmation/new key. Unknown/processing → trusted UI S7. Lost successful response → authoritative refresh. Undispatched command → exact frozen key/body replay. Two prepared finance tabs and duplicate clicks produce one success. HTTP/domain tests cover changed-payload replay and stale versions/quotes. |
| E: protected COD/security | Passed at recorded layers | Actual COD reveal/dismiss/client-clock expiry, cache/storage checks and explicit transfer confirmation. Deterministic HTTP checks cover server deadline, capability expiry, denied non-finance/no-reveal execution and masked projections. Component tests cover late response/revocation and country cleanup. No real transfer. |

## Current executed checks

- Storefront targeted Node batch: 141 passed, 0 failed/skipped. Files: partial-returns calculator/domain/http/customer/tracking, storefront-mock, order-returns, guest-order-tracking, country-feature-completion, orders-cancel, notifications. This precedes the three new financial tests.
- Dashboard Returns + Orders excluding opt-in shared HTTP: 23 files, 368 passed. This precedes two new frozen-command tests. Overlapping totals must not be added to later focused runs.
- Shared browser cases completed: `sequential`, `necklace`, `fees`, `failed`, `unknown`, `processing`, `lost`, `replay`, `race`, `cod`. Final sequential/cod/race runs include the display fixes and expanded assertions. Earlier financial/outcome runs remain current for unchanged command behavior; their older runner revisions did not include all later display/expiry assertions.
- Final Storefront focused batch: **144 passed, zero failed/skipped**, same eleven-file command as the 141-test entry batch plus the three new financial cases and the destination-revision assertion. No overlapping totals are added together.
- Full Storefront `node --test --test-concurrency=4 --test-reporter=tap 'tests/*.test.mjs'`: **998 tests, 928 passed, 70 failed**. The 69 prior failing test identities are unchanged. The additional `Order Product rendering submits Product ID and keys by Order Item ID` fails because `OrderItems` calls `useTranslations` without an Intl provider in the test. It also fails with the identical stack from an untouched `git archive HEAD src tests package.json` snapshot outside the repositories using the same dependencies. It therefore predates Phase 08; no assertion was weakened or skipped. The full suite preceded the final extra assertion in the existing COD test; the final focused rerun covers it.
- Final Dashboard `node node_modules/vitest/vitest.mjs run src/modules/return-requests src/modules/orders src/modules/warehouses --exclude '**/partial-returns.shared-http.test.ts' --maxWorkers=1`: **412 passed, 3 failed, zero skipped**, 29 passing files and one failing file. Returns + Orders account for **374 passing tests**. Only the three historical `WarehousesPage` city-validation, edit city-conflict and delete stock-conflict failures remain; identities match the Phase 05 baseline evidence.
- Dashboard shared HTTP with `RAFAL_SHARED_HTTP=1`: `node node_modules/vitest/vitest.mjs run src/modules/return-requests/__tests__/partial-returns.shared-http.test.ts --maxWorkers=1`: **12 passed, zero failed/skipped** against the final seven-file simulator fingerprint.
- Existing Dashboard `node phase04.local/warehouse-browser.mjs`: passed all four physical conditions, evidence upload/retry/removal/preview/download, note, logout cleanup, assignment denial, drawer focus and Arabic mobile layout. `REFUND_CASE=exclusions` and `REFUND_CASE=close` with `node phase04.local/refund-browser.mjs`: passed; one and zero successful attempts respectively. These pre-existing workstation runners remain ignored, not product additions.
- Existing Storefront `node tests/e2e/partial-returns-tracking.mjs`: passed lifecycle, safe failed-refund text, O1 totals, cancellation/replay/double click/review race, pagination/deep link, legacy, mobile RTL and protected guest cancellation/revocation. `--evidence`: passed synthetic HEIC download fallback, fifth/oversized-file rejection, removal failure/retry and upload authorization loss clearing banking. These were executed again in Phase 08, not copied historical results.
- Existing Storefront `node tests/e2e/partial-returns-customer.mjs` (online and protected-guest sections): passed select-all full quantities, estimates/reason restrictions/required evidence, interrupted upload/retry/preview, confirmation invalidation, keyboard submission, refresh without duplicates and guest two-tab conflict with preserved notes/fresh confirmation. Added the select-all assertion. The older runner initially overwrote three tracked screenshots; their new evidence was copied to `%TEMP%/rafal-phase08-customer/` and their original HEAD bytes restored. The runner now writes to that temporary directory and omits populated COD-form screenshots. That final output-path/privacy-only change passed syntax/scoped lint; the browser behavior run preceded it.

### Static validation and builds

Storefront full ESLint (`node node_modules/eslint/bin/eslint.js .`) and TypeScript
(`node node_modules/typescript/bin/tsc --noEmit`) passed. Production
`node node_modules/next/dist/bin/next build --webpack` passed: 95 static pages,
with a dedicated native loopback simulator and production fixture bypasses off
(`RAFAL_MULTI_COUNTRY_MOCK=0`, `RAFAL_RETURN_GUEST_FIXTURE=0`, `RAFAL_MAP_E2E=0`,
`USE_MOCK_API=false`, `USE_MOCK_AUTH=false`). `SITE_URL` was localhost and both API
variables pointed at the owned ephemeral simulator. No live backend was used.
The workstation-only build launcher and output are in `%TEMP%`, not product files.

Dashboard changed TS/TSX/JSON file Prettier check and changed TS/TSX ESLint passed.
`node node_modules/typescript/bin/tsc -b --pretty false --force` and
`node node_modules/vite/bin/vite.js build` passed. Vite retains the existing
greater-than-500-kB chunk warning. No dependency or bundle refactor was attempted.

Final focused Storefront command (installed Node on process-local PATH):

```text
node --test tests/partial-returns-calculator.test.mjs tests/partial-returns-domain.test.mjs tests/partial-returns-http.test.mjs tests/storefront-mock.test.mjs tests/partial-returns-customer.test.mjs tests/partial-returns-tracking.test.mjs tests/order-returns.test.mjs tests/guest-order-tracking.test.mjs tests/country-feature-completion.test.mjs tests/orders-cancel.test.mjs tests/notifications.test.mjs
```

Browser/shared HTTP test processes were run serially with build/regression work,
apart from lightweight read-only inspection. Logs use `%TEMP%/rafal-phase08-*`;
cross-app screenshots use `%TEMP%/rafal-phase08/<case>/`; tracking/evidence reuse
`%TEMP%/rafal-phase07-browser/`. The pre-existing Dashboard runner artifacts stay
ignored in `phase04.local/phase05` and `phase04.local/phase06`. Initial harness
failures (wrong read assertion/fixture envelope and a race-case screenshot timeout)
were corrected without changing business expectations; final relevant reruns pass.

## Confirmed defect and targeted changes

- **P08-01, low, Storefront:** after all units settle, account/guest detail status-copy maps lack `refunded`; the Arabic browser screenshot renders raw `refunded`. Added localized `refunded` and `completed` terminal lifecycle labels in both copy maps and Arabic/English resources. The browser runner now rejects raw `refunded` in Arabic. Financial/status authority is unchanged.
- **P08-02, low, Dashboard:** terminal order lifecycle labels fall back to raw codes. Added localized `refunded`/`completed` labels and bilingual component regression coverage.
- **P08-03, medium, Dashboard:** canonical O1 fractional VAT rate `0.15` rendered as `0.15%`. Format the rate as a percentage only for the O1 return-summary extension; legacy percentage-unit rates retain existing behavior. Historical amounts are untouched. Component tests cover both contracts; the final sequential browser run and inspected Arabic mobile screenshot show `15%`.
- Added reusable shared browser orchestration and the two precise synthetic worked-example fixtures. Added exact 150-versus-100 cap rejection/alert-dedupe and fee calculation tests. Dashboard adds frozen-command refresh/revocation regression cases and includes the new fixture module in runtime fingerprinting. No speculative production refactor.

## Acceptance-criteria coverage

“Passed” below means the local behavior at the named test layer, not external-service acceptance. Browser setup in the pre-existing focused runners uses HTTP fixtures; only the new principal cross-application runner uses UI for every lifecycle mutation. Tests do not establish production durability or real provider behavior.

| Story / criteria | Result and evidence |
| --- | --- |
| US-044 AC-01 | Passed: deterministic domain Riyadh exclusive-midnight eligibility/deadline tests; no real-time overnight browser wait. |
| US-044 AC-02,03,07,09; AS-04 | Passed: sequential shared browser estimates, remaining quantities, one-open-return invariant, creation/reference/history and fully returned eligibility. |
| US-044 AC-04,05,06,08 | Passed: existing customer browser explicitly checks select-all full quantities, personalized reasons and mandatory evidence; SA checksum validation passes at utility/HTTP layers. COD browser submits valid synthetic banking. |
| US-044 AS-01,02 | Passed at domain/HTTP layers: deadline, changed quantity/version and invariant enforcement. |
| US-044 AS-03 | Passed: customer and warehouse interrupted-upload browser retries and required-file guards. |
| US-051 AC-01,06 | Passed: R2 X3/Y2 → X3/Y1 in real manager UI, authoritative Y1 estimate and customer-visible decision/reason. |
| US-051 AC-02–05,07; AS-01,02 | Passed at review component/domain/HTTP layers: complete rejection, required rejection/instructions, canonical defaults, preserved original reason, cancellation/racing review and explicit fault changes. |
| US-075 AC-01,02,04,05; AS-01 | Passed: principal mixed receipt plus focused warehouse browser covering damaged/nonmatching/shortage, condition-bound evidence and parcel note; HTTP enforces over-receipt/mandatory exclusions. |
| US-075 AC-03 | Passed for local damaged disposition only. Blocked for real Odoo stock posting: backend/US-136 integration, not a browser-owned stock operation. |
| US-075 AS-02 | Passed at domain/component/HTTP layers: expired/cancelled return cannot receive; append-only late-parcel note does not issue receipt/stock commands. |
| US-159 AC-01–04 | Passed: sequential, necklace and COD fee browser cases; exact 162/378/175/190 results and existing calculator. |
| US-159 AC-05; AS-02 | Passed: focused finance browser exclusion and S8 closure; condition/reason/customer projection tests; S8 produces no successful attempt. |
| US-159 AC-06 | Passed: real failed browser case, authoritative Received state, customer safe processing, fresh permitted command/new key; HTTP alert/attempt guards. |
| US-159 AC-07 | Passed at calculator/HTTP/component layers: exact 150 proposal versus 100 balance, no clamping/attempt/settlement and deduplicated alert. No separate cap-failure browser fixture was run. |
| US-159 AS-01 | Passed: real manager read-only check plus exact permission/capability and server denial tests. |
| US-159 AC-08,09 | Not executed: explicitly excluded Product Phase 2 loyalty/affiliate behavior. |
| US-158 AC-01,02,04,05; AS-02 | Passed: sequential shared browser, safe failed-payment browser, parsers and order summary tests. |
| US-158 AC-03; AS-01,03 | Passed: tracking browser cancellation/review race and protected-guest cancellation/revocation, plus guest HTTP/component boundaries. Ordinary lookup does not grant mutation authority. |
| US-158 AC-06 | Passed only for local safe destination/status-event shape and linking. Blocked for real SMS/push/email delivery and populated production inbox: backend/provider dependencies. |
| US-160 AC-01–06; AS-02 | Passed: calculator exact allocation/remainder/ties and refund ceiling tests; sequential and full-fault browser results. R2 uses accepted local 49.31 VAT. |
| US-160 AC-07 | Not executed for UAE financial execution: Product Phase 2. Wrong-country access denial is tested. |
| US-160 AS-01 | Passed for fail-closed missing/corrupt historical facts. Blocked for production one-time historical backfill/Finance review, pending owners. |

## Authorization and financial integrity

The executed raw HTTP suite enforces account ownership, guest grant scope/expiry/revocation, country, exact staff permissions and warehouse assignment; it verifies restricted warehouse projections and legacy/partial command separation. Dashboard tests cover read-only and Super Admin non-bypass, scope-keyed queries, late response cleanup, frozen-command invalidation, authorization generations and stale confirmations. UI visibility alone is not counted as authorization proof.

Money remains authoritative in the Storefront simulator/calculator: integer minor-unit calculation, immutable paid totals/line identities, retained shortages, excluded nonmatching units, zero-value nonexcluded units remaining Received, cap failure without clamping, and one settlement per eligible attempt. The new UI fix formats only the VAT rate. No independent browser refund calculator, new gateway or shared ledger was added.

COD uses synthetic values only. Raw bank values are checked as absent from ordinary projections, Query/Mutation caches and browser storage; console inspection records only a boolean. Screenshots avoid the protected dialog and populated customer bank inputs. Server and client expiry use separate deterministic checks. Provider-side logging, real encryption and durable audit remain production dependencies.

## Visual and manual boundaries

Actual request, submitted receipt and history screenshots are compared with the three preserved references. Existing account shell, stacked mobile cards, summary hierarchy, historical lines and semantic status presentation remain. Synthetic images are intentionally absent; staff-entered reasons retain their original language. Dashboard uses its existing shell, controls, cards and dialogs. Full-page screenshots include fixed navigation at the current scroll position; they are not viewport-obstruction measurements.

Viewport assertions cover desktop, 768px tablet and 390px mobile, Arabic RTL and English LTR. Browser keyboard/dialog and reduced-motion checks are recorded per executed runner revision. Viewport simulation is not physical-device or screen-reader acceptance. The consolidated customer layout still needs Product Owner approval.

### Manual QA Needed

- Physical touch phones/tablets, real-device HEIC decode/download, and screen readers announcing progress/errors/dialogs.
- Final PO comparison of consolidated request layout and realistic historical imagery/content against all three references.
- Broader slow-network, actor/country-switch and cross-tab permutations beyond the deterministic cases actually executed.

## Production and historical boundaries

Production guest verification, populated notification inbox envelope, SMS/push/email delivery, secure durable evidence storage/scanning/retention, banking encryption/step-up/audit, provider reconciliation, durable transactions/idempotency and Product Phase 1 Odoo receipt integration remain backend/owner dependencies. P-01–P-17 and UX-01 retain their recorded owners. P-16 remains unresolved: local R2 VAT 49.31 does not amend source 49.30 or imply Finance approval. Low-value disposition remains local P-17 policy. Product Phase 2 loyalty/affiliate/credit notes/new country execution are excluded.

Historical debt: Storefront's 69 prior baseline failures plus the current-HEAD product-review/provider failure described above; Dashboard's three warehouse-management failures; default Turbopack Node-shim limitation; Dashboard build chunk warning. Failure comparison used test identities, not only counts. Phase 09 is not started.

## Final checkpoints, verdict and handoff

Both final branches remain `dev` at the exact starting HEADs above. Storefront has
12 Phase 08 files (nine modified, three new); Dashboard has eight modified files.
No unrelated initial work existed, no tracked screenshot changes remain, and no
dependency, lockfile or canonical-document changes occurred. Both `git diff --check`
commands pass. This is an uncommitted reviewable checkpoint, not a new Git revision.

- Storefront diff: account/guest terminal translations, startup-only financial
  examples, calculator/HTTP assertions, new portable cross-app browser runner,
  customer select-all/artifact handling, this matrix and implementation status.
- Dashboard diff: terminal status localization, contract-specific VAT-rate display,
  six added regression cases, seven-file fingerprint/default-fixture isolation,
  and a status checkpoint referencing this matrix.

No known critical/high feature defect or new unresolved feature regression remains.
All mandatory local A–E conditions have evidence at the explicitly recorded layers;
cap/zero-value denial were not separately browser-run. Local financial/security
acceptance does not depend on that missing redundant browser layer because real
HTTP denial and rendered component guards are tested. The full suites are **not
green**: Storefront has 70 pre-existing failures (69 historical matches plus one
reproduced on untouched current HEAD); Dashboard retains its same three warehouse
failures. Default Turbopack was not rerun; the passing build is Webpack.

**Verdict: accepted locally; ready for separately authorized Phase 09 Backend
Handoff.** Phase 09 has not started. Production readiness, physical-device and
screen-reader acceptance, and Product Owner layout sign-off are not claimed.
The unexecuted/manual/production exclusions above remain visible handoff items.

Suggested separate commits, not created:

- Storefront: `fix(partial-returns): stabilize cross-app QA and terminal status labels`
- Dashboard: `fix(orders): correct return status labels and VAT presentation`
