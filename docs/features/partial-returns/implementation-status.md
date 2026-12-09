# Phase 02 implementation checkpoint

2026-12-09. Branch `dev`; starting and final HEAD
`3645beb1147b9bbd7c50e30f6437565a210e82fb`. Changes are uncommitted.
No Dashboard source, customer return UI, dependency, production service or canonical
contract/requirements artifact was changed.

## Implementation

| Subphase | Implementation and evidence |
| --- | --- |
| 02-A | `scripts/partial-returns/calculator.mjs`: pure BigInt minor-unit arithmetic, exact decimal parsing, rational half-up allocation/VAT, historical line validation, prior settlement validation, final-unit reconciliation, conditional fees, no COD refund, whole-order cap result. Seven calculator tests pass. |
| 02-B | `domain.mjs`: one process-owned return/order ledger, independent versions, disjoint reservations and terminal retention, seven states, Riyadh deadline, approval expiry, replay before version checks, signed stateless quotes, frozen uncertain attempts, trusted reconciliation, audit/notification/receipt/alert effects. Eight domain tests pass. |
| 02-C | `http.mjs`, `evidence.mjs`, `projections.mjs`, existing `scripts/storefront-mock.mjs`: shared native HTTP service, exact permission/warehouse checks, customer/staff/warehouse projections, bounded evidence, synthetic COD reveal, legacy guards, O1 return-enabled order projections and protected guest provisioning. |
| 02-D | Thirteen HTTP tests, existing mock regressions, protected Chromium guest flow and production rejection check executed. TypeScript, full lint and production build pass. Full-suite baseline comparison is recorded below. |

The RF-10517 sequence is 162.00 / 378.00 / 135.00 SAR, total products 675.00;
shipping remains unpaid on that mixed-fault sequence. R2 VAT **49.31** is the
accepted local P-16 policy, not production Finance approval. Original invoice VAT
remains its stored 91.30 SAR. The 0.02/four-unit case retains nonexcluded zero-value
units in Received. A cap-rejected refund makes no attempt or settlement and emits
one replay-deduplicated safe alert.

Simulation modules are not imported by the storefront. The only application changes
are the protected development guest lookup/G1 bridge and narrow shared transport
guards in `return-guest-fixture.ts`, `guest-orders-api.server.ts`, `backend-request.ts`
and `server-api.ts`. Fixture credentials are stripped outside the explicit local
development configuration. Existing account authentication stays separate.

## Startup and fixtures

From the Storefront root, with Node available:

```powershell
node scripts/storefront-mock.mjs
```

Both applications use **`http://127.0.0.1:3111`**, without another `/api` prefix.
Default allowed browser origins are localhost/127.0.0.1 ports 3000 and 5173.
`RAFAL_MOCK_PORT` and `RAFAL_MOCK_ORIGINS` retain their existing meanings.
The mock refuses `NODE_ENV=production`. Restart clears all state, commands, bytes,
grants and attempts. Refresh does not.

On this workstation the Node shim initially had no active version. Commands were
run with the installed executable directly, without changing system configuration:

```powershell
$node = 'C:\Users\geexar\AppData\Local\Author Software\nvm\installs\v24.19.0\node.exe'
& $node scripts/storefront-mock.mjs
```

| Actor / order | Local entry point |
| --- | --- |
| Customer 901 | Existing phone OTP fixture `+966501234567`, OTP `123456`; backend token `rafal-local-customer-901`. Owns RF-10517 (SA/SAR) and RF-10520 legacy history. |
| Customer 902 | Existing separate customer fixture; RF-10518 is AE/AED isolation data. No new UAE refund execution role is enabled. |
| Manager 5 | `returns-manager@example.invalid`; exact `returns.manage`. |
| Warehouse 6 | `returns-warehouse@example.invalid`; exact `returns.receive`, assigned warehouse 1. |
| Finance 7 | `returns-finance@example.invalid`; exact `orders.refund`, restricted synthetic bank reveal capability. |
| Unassigned warehouse 8 | `returns-unassigned@example.invalid`; receive permission but no warehouse assignment, for negative tests. |
| Legacy 91 | RF-10520 pending reason-only return; no fabricated line/receipt/refund fields. |
| Guest RF-10519 | Explicit browser launcher below; unpredictable session credential and preverified synthetic proof are provisioned over parent/child IPC, never a public bootstrap endpoint. |

Staff login uses the existing multipart `/dashboard/auth/login` with password
`rafal-local-only`. Tokens follow the existing local pattern `rafal-local-staff-ID`.
Seeded login accounts are read-only through staff management. Roles never grant a
Super Admin bypass. Send `X-Country-Code: SA` and the actual language header.

Optional trusted **startup-only** synthetic payment selection:

```powershell
$env:RAFAL_RETURN_PAYMENT_OUTCOME = 'unknown' # succeeded (default), failed, unknown, processing
node scripts/storefront-mock.mjs
```

`failed` fails the first attempt per return; an explicit fresh retry succeeds.
`unknown`/`processing` reserve the attempt; S7 uses trusted synthetic success.
Tests inject clocks/outcomes directly into the same service factory for unresolved
and failure branches; there is no public outcome override endpoint.
Set `RAFAL_RETURN_TENDER=cod` before startup for the RF-10517 COD fixture.
Only `SA1000000000000000000000` / `SYNTHETIC TEST HOLDER` is accepted as synthetic
bank input. The seeded protected finance session lasts one hour from mock startup;
S10 reveal lasts five minutes; S6 also requires a transfer reference/date.
No bank transfer or provider request is made.

## Endpoint inventory and Dashboard integration

| Operations | Implemented surface |
| --- | --- |
| C1–C6 | `/orders/{orderNumber}/return-context`, plural collection/detail, customer quote, create, cancel. |
| E1–E4 | `/orders/{orderNumber}/return-evidence` upload, metadata/content reads and staged removal. |
| G1 | `/orders/{orderNumber}/return-access-grants`, protected session/proof exchange. |
| S1–S2 | `/dashboard/return-requests` collection/detail; `contract=partial_returns_v1` negotiates the new/legacy union. |
| S3–S10 | Review/final quote, review, receipt, refund, attempt reconcile, all-excluded closure, order parcel notes and restricted bank reveal. |
| P1 | Existing staff profile extended with server-owned `return_access`. |
| O1 | Return-enabled fixtures appear in existing customer/staff order list/detail surfaces, with historical totals and current return aggregates. Unrelated checkout/order fixtures remain on their existing handlers. |
| L1 | Legacy customer singular reads/creates and staff approve/reject remain reason-only; new records reject legacy commands. Shared open-return guard blocks legacy bypass. |

Dashboard should log in with one of the seeded roles, use this same API base, include
the negotiated S1/S2 query and UUID `Idempotency-Key`, and send the current independent
order/return versions. Fetch canonical detail after acknowledgements. A same-key
replay intentionally returns its original acknowledgement; read detail for current
state. No automatic mutation retries. Warehouse users use S1 expected view and
the warehouse projection, not customer C1. Safe financial readers use S3; only F
executes. Raw banking data comes only from S10 and must stay out of query caches.

The Dashboard repository was located at `D:\personal-projects\rafal-dashboard`.
Its legacy service/filter payloads were inspected read-only. No Dashboard application
changes or cross-application visual acceptance are claimed.

## Verification commands and results

```powershell
node --test tests/partial-returns-calculator.test.mjs tests/partial-returns-domain.test.mjs tests/partial-returns-http.test.mjs tests/storefront-mock.test.mjs
node tests/e2e/partial-returns-guest.mjs
node tests/e2e/partial-returns-guest.mjs --production
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js
node node_modules/next/dist/bin/next build
git diff --check
```

- Final focused calculation/domain/HTTP/mock run: **39 passed, 0 failed**.
- Wider targeted regression run (orders, return UI boundary, guest lookup, payment
  contract/orchestration and phone authentication): **176 passed, 0 failed** before
  the final simulator-only additions; the modified simulator was then rerun above.
- Chromium development launcher: passed lookup → server-held G1 exchange, repeated
  lookup replay, host-only HttpOnly cookie/account isolation, no credential/proof
  disclosure, and teardown revocation. Uses local ports 3104 and an ephemeral mock.
- Chromium production launcher: passed rejection with the fixture flag deliberately
  enabled; cookie was ignored and no grant was exchanged. Uses port 3105 and the
  already-built application. Mock production-start rejection also passes.
- TypeScript: exit 0. Full repository ESLint: exit 0, no warnings. Production build:
  exit 0, all 95 static pages generated. Build used loopback API/site values, with
  mock and guest flags disabled; no production API was called.
- Whitespace check passes. Canonical LF-normalized SHA-256 values remain exactly
  those accepted in README; contract Git blob remains
  `3c91a469d9eaf28c1606caaa154792f6c73c280e`.

Full repository command: `node --test --test-concurrency=4 --test-reporter=tap 'tests/*.test.mjs'`.
Final result: **948 tests, 879 passed, 69 failed**. An isolated `git archive HEAD`
copy at the starting commit, using the same installed dependencies and Node,
reported **920 tests, 851 passed, 69 failed**. Failure names match exactly after
removing test-number prefixes. The 28 added tests pass; no additional failing test
remains. Existing failures include Affiliate, older locale-sensitive adapters,
Cart recommendation lifecycle and PDP presentation/availability expectations.
The first broad run found one additional payment-result VM failure (`process` was
absent); its test runtime now supplies `NODE_ENV=test`, and all nine tests in that
file pass without changing assertions. This minimal launcher adaptation is included.

Detailed TAP reports are in the workstation temporary directory as
`rafal-returns-baseline.tap` and `rafal-returns-final.tap`; they are not committed.
The baseline source snapshot is also temporary and did not reset/switch/modify the
working tree. The full suite is **not green**; unrelated failures were preserved.

## Phase 02-E stabilization checkpoint

Starting checkpoint: clean `dev` at `a5afd347c9d55d8ec1a1c208cd03f6aa32e1b730`.
The earlier A–D history above is preserved; that work was subsequently committed
before this task. Phase 02-E changes remain uncommitted. No Dashboard files,
application boundaries, dependencies or canonical documents were changed.

| Finding | Verified disposition |
| --- | --- |
| INT-01 | Suspected progress bug disproved. RC.2 §3.2 expressly makes both failure and unknown customer `refund_progress=processing`. Definitive failure remains Received, exposes a safe failed attempt to staff, enables F retry and disables reconcile; unknown/processing blocks retry. Added HTTP tests for direct failure and reconciliation-to-failure. No enum or progress policy change. |
| INT-02 | Suspected sequential quota bug disproved. Attachment changes `return_id` from null to the owning return, so attached historical customer files no longer match the next staged allocation. Added four-photo terminal-return/next-request regression, removal/replay checks and historical binary-access assertions. Old bytes remain in the process-memory accounting. |
| INT-03 | Confirmed: C2 used insertion order and appended legacy rows. Fixed unified sorting by `created_at DESC, id DESC` before pagination. Tests include equal timestamps, three pages and mixed legacy/new history. |
| INT-04 | Existing implementation matches the approved local interpretation: StaffReturn has all historical order lines; WarehouseReturn has submitted return lines only. Raw HTTP tests verify those IDs and absence of customer identity, bank/method fields, audit, attempts and submission/review snapshots. No projection expansion or canonical edit. |
| INT-05 | Confirmed: negotiated S1 allowed a no-permission actor to receive an empty 200 list; now 403 FORBIDDEN. Explicit foreign-warehouse filtering now returns 403 WAREHOUSE_SCOPE_VIOLATION. Legacy approve/reject checked pending state before awaiting the body; a delayed command could overwrite another decision. Recheck authoritative actor and pending state immediately before synchronous commit. A deterministic streamed-body test lets rejection and a new C5 succeed before releasing the old approval, which must return 409 INVALID_TRANSITION. Concurrent receipt/refund, replay authorization, guest-grant, country/order and legacy-open protections pass. |
| INT-06 | Confirmed: O1 hard-coded Delivered and filtered by that constant after full settlement. O1 now derives Refunded when all units settle, or Completed only after window closure/no open return and collected COD where applicable; fulfillment remains its historical separate field. Status filters use the same projection. Seeded orders explicitly record the existing collected-payment fact. Tests preserve paid money, per-line refunds, fee remainder, partial/full labels, retained shortages/exclusions and UAE execution denial. |
| INT-07 | No calculator/evidence policy defect confirmed. Added negative fixed-discount rounding residual/tie and irreconcilable-allocation cases; added wrong-condition evidence rejection before receipt commit. Existing low-value, historical-fact, MIME/signature/size, expiry, cap-alert deduplication and no-partial-settlement tests pass unchanged. |

Changed files: `scripts/partial-returns/http.mjs`, `projections.mjs`, `domain.mjs`,
`tests/partial-returns-http.test.mjs`, `tests/partial-returns-calculator.test.mjs`,
and this checkpoint. Calculator and evidence implementation files are unchanged.

Executed verification:

- Same focused calculator/domain/HTTP/mock command documented above: **49 passed,
  0 failed** (10 added tests). Includes actual standalone mock startup and reads.
- `node node_modules/typescript/bin/tsc --noEmit`: exit 0.
- `node node_modules/eslint/bin/eslint.js scripts/partial-returns tests/partial-returns-calculator.test.mjs tests/partial-returns-http.test.mjs`: exit 0, no warnings.
- `git diff --check`: passed. Both canonical LF-normalized hashes still match the
  accepted values. No production build or broad-suite rerun: application/transport
  boundaries did not change, and the 69 historical failures remain outside scope.
- Existing HTTP guest grant/scope/revocation tests reran; browser guest launcher
  was not rerun because its application transport and fixture mechanism did not change.

Shared integration setup above remains current: `node scripts/storefront-mock.mjs`,
base `http://127.0.0.1:3111`, country header `X-Country-Code: SA`, manager/warehouse/
finance IDs 5/6/7, reference order 10517, negative warehouse 8, legacy order 10520.
Startup-only payment outcome and COD settings, login credentials, loopback CORS
and process restart/reset behavior are unchanged. No public provisioning or
payment override endpoint was introduced. The installed Node executable workaround
above was used for verification.

Integration readiness: ready for Dashboard consumer verification against this
shared HTTP process. No cross-repository incompatibility requiring a contract
change was found. INT-04's specific actor definition is the local interpretation;
the canonical owner can reconcile the broader wording in a future contract revision.
Changing customer failure progress would likewise require an explicit contract
revision; consumers must use staff attempts/capabilities to distinguish failure.
Production approvals and simulation limitations below remain unchanged.

## Phase 02-E P1 integration blocker correction — 2026-12-09

This checkpoint supersedes the earlier integration-readiness statement above.
Dashboard reported 10 passing / 2 failing cross-repository checks, both blocked
by the return simulator's replacement P1 profile omitting six required country
fields. Read-only inspection of Dashboard `country-contract.ts` and
`profile.service.ts` confirmed the required fields and runtime validation.

Correction: P1 now falls through to the existing standalone Dashboard profile
handler, which uses `allowedCountries(admin)` and the complete existing country
fixtures. The returns module supplies only the additive `returnAccess(id)`
projection. No separate country configuration remains in the returns module.
Existing admin, roles, exact permissions, country scope, default country and
explicit warehouse assignments are preserved; actor 8 still has no warehouses.
Dashboard source and validation are unchanged.

Changed files: `scripts/partial-returns/http.mjs`,
`scripts/storefront-mock.mjs`, `tests/partial-returns-http.test.mjs`,
`tests/storefront-mock.test.mjs`, and this checkpoint.

Executed verification:

- Six new **standalone process HTTP** P1 tests passed: manager 5, warehouse 6,
  finance 7, unassigned warehouse 8, existing staff 1/2/3, and unauthorized
  requests. Complete SA country fields and values match the normal profile;
  permissions, access modes, default country and return access are asserted.
  Regional paused-country and empty-assignment semantics are preserved.
- Two injected-clock HTTP COD scenarios passed: S6 before reveal denied;
  authorized finance S10 reveals synthetic bank details with no-store;
  five-minute reveal expiry denies S6 using a fresh quote; a renewed reveal
  permits settlement; one-hour finance capability expiry denies S10 while the
  return remains Received. Ordinary projections remain masked. No wall-clock
  waiting, public clock controls or real banking operations were introduced.
- `node --test tests/partial-returns-calculator.test.mjs tests/partial-returns-domain.test.mjs tests/partial-returns-http.test.mjs tests/storefront-mock.test.mjs`:
  **56 passed, 0 failed** (8 calculator, 8 domain, 23 HTTP, 17 standalone mock).
- `node node_modules/typescript/bin/tsc --noEmit`: exit 0.
- `node node_modules/eslint/bin/eslint.js scripts/partial-returns scripts/storefront-mock.mjs tests/partial-returns-calculator.test.mjs tests/partial-returns-domain.test.mjs tests/partial-returns-http.test.mjs tests/storefront-mock.test.mjs`:
  exit 0, no warnings.
- `git diff --check`: passed. Canonical LF-normalized SHA-256 remains unchanged:
  requirements `92F39314E44314EFCEDA8565D78B0D0D4A254C566205A422B1EB39217E8BB664`;
  API contract `8C3C1F1369F398EE9D69C4E59ED04B27CF1F2F6C0EE257F6B8221E0DEA05291E`.
  No unrelated historical-failure investigation or application build was rerun;
  changes are confined to the standalone mock, tests and this record.

Simulator identity for rerun: base HEAD
`4fac71056f1a0753f266a522fbdc6bcb8de33ff0` plus this uncommitted patch.
Git source blob fingerprints (`git hash-object`, without writing objects):

- `scripts/partial-returns/http.mjs`: `ff6de95fedf9eb3b7b4c6e68c7b37cd860e5a0ab`
- `scripts/storefront-mock.mjs`: `d9345a01e271df3939096aa5508cd0c31d832764`

Restart the shared process from this working tree with
`node scripts/storefront-mock.mjs`; use `http://127.0.0.1:3111`, existing login
fixtures, `X-Country-Code: SA`, and IDs 5/6/7 (negative warehouse 8).
For protected COD integration, set startup-only `RAFAL_RETURN_TENDER=cod`
before launching a fresh process. The restart resets the synthetic ledger and
one-hour finance capability. All other existing startup settings remain valid.

No known Storefront P1 blocker remains. The Dashboard cross-repository rerun
is still pending; the prior 10/2 result is not claimed as a new 12/0 result.
No commits, pushes, merges or Phase 03 work were performed.

## Phase 03 customer request and submitted receipt

2026-12-09. Base HEAD `638e0f9c829622fae8a420e575bac36f7adf591e`.
The user accepted the previous shared integration result: 12 passed, zero
failures/skips. Phase 03 was separately authorized. Changes remain uncommitted.

### Implemented routes and source ownership

- Account: `/sa-en/account/orders/{orderNumber}/returns/new` and
  `/sa-en/account/orders/{orderNumber}/returns/{returnId}/submitted`.
- Protected guest: `/sa-en/orders/{orderNumber}/returns/new` and
  `/sa-en/orders/{orderNumber}/returns/{returnId}/submitted`.
- `/sa-ar` is the Arabic equivalent; locale/country routing remains canonical.
  AE routes preserve their country scope and fail closed on unavailable refunds.
- The four pages are Server Components. Account pages retain the existing
  authenticated account layout. Guest pages reuse Container and the same feature
  page; ordinary lookup alone does not grant access.
- `src/features/order-returns/api/partial-return-dto.ts`: focused handwritten
  runtime parsers using existing validators; customer context, quote, receipt,
  command acknowledgement and evidence metadata. Legacy is a discriminated read.
- `server/partial-returns.server.ts`, `server/partial-return-actions.ts`: existing
  serverApi/session boundary for C1/C3/C4/C5, no-store, no mutation retries,
  order/country identity checks and safe errors. Banking never enters logs/URLs.
- `components/partial-return-entry.tsx`, `partial-return-page.tsx`,
  `partial-return-form.tsx`, `return-evidence-input.tsx`,
  `utils/partial-return-form.ts`: authoritative entry, consolidated local draft,
  line validation, quote generation guards, explicit confirmation and receipt.
- `api/return-evidence-client.ts` and
  `src/app/api/orders/[orderNumber]/return-evidence/[[...evidence]]/route.ts`:
  bounded authenticated E1–E4 mediation, real upload progress, per-file retry,
  staged removal, authorized blob preview/download and HEIC fallback. The shared
  HTTP client gains opt-in binary response handling; JSON behavior is unchanged.
- Existing account order detail and guest result provide entry points. Guest
  lookup exposes only a boolean obtained from an authorized C1 read, never proof
  or fixture credentials. The existing fixture helper permits exact-host,
  same-origin read navigation only in its explicitly enabled local environment;
  mutations still require Origin, and account/fixture credentials never combine.
- Existing Arabic/English account messages, country route/API gates and relevant
  tests were extended. No dependency, Dashboard source or financial calculator
  was added or changed.

### US-044 coverage

| Criterion | Implementation and evidence |
| --- | --- |
| AC-01 / AS-01 | C1 controls entry and deadline; backend rechecks C5. Expiry reconciles context, preserves draft and clears confirmation. Domain expiry tests and customer eligibility validation pass. |
| AC-02 | C4 provides 162.00 SAR for two X units; both browser tender runs verified it. No client refund arithmetic. |
| AC-03 / AS-02 | Quantity controls and validation use available_quantity by historical line ID. Three-unit bound is unit-tested; domain/HTTP sequential refunds remain green. Conflicts reload C1 without silently resubmitting. |
| AC-04 | Select-all selects each available line at its full authoritative quantity; unavailable lines stay disabled. |
| AC-05 | Reasons come from each historical line's allowed_reason_codes; browser verifies the three personalized-product reasons. |
| AC-06 / AS-03 | Required photos, four-file/5,000,000-byte limit, note rules, unresolved upload blocking and individual retry/removal. Browser verifies missing-evidence rejection, upload failure/retry and protected preview. |
| AC-07 | C1 open-return state hides creation; order detail shows processing. Simulator enforces one open request atomically. |
| AC-08 | General SA format/modulo-97 and holder validation, transient input, masked post-submit method. COD browser verifies invalid checksum and synthetic successful submission. |
| AC-09 | C5 acknowledgement navigates to C3-backed submitted receipt with actual reference, lines and retained estimate. Refresh is read-only; browser checks exactly one record. Notifications remain simulator/backend responsibilities. |
| AS-04 | Zero availability disables selection and suppresses new creation through C1. Full order tracking labels remain Phase 07. |

Quote identity is bound to normalized financial selection and order version.
Outdated responses are discarded by generation; notes/evidence/bank edits clear
confirmation while preserving a valid calculation. Quotes do not invent a local
TTL. An ambiguous C5 result locks the draft and permits only explicit same-key,
same-body replay. A synchronous guard prevents double submission. Scope changes
remount the form; confirmed completion/session denial clears bank input.

### Visual reference alignment

All three original PNGs were inspected. Request/submitted are the primary
references; order detail was used only for entry/integration. The consolidated
form retains the account sidebar, existing header/footer, white bordered cards,
historical product details, adjacent desktop summary and centered submitted
receipt. Mobile stacks the summary after the selection; logical layout supports
Arabic RTL. Existing typography, controls, radii and semantic colors are reused.
No decorative animation or new global state was introduced. PO confirmation of
the consolidated interpretation remains pending as previously recorded.

RC.2 C1 exposes historical paid line totals, not an exact allocated paid amount
for each individual unit. The form labels that total honestly and uses C4's
per-selection estimate; it does not divide money in React or reprice catalogue
data. Synthetic historical image URLs are null, so screenshots show placeholders;
real historical public URLs use Next Image.

### Simulator fixture correction

The previous synthetic `SA5300000000000000000000` was not checksum-valid:
rearranged digits modulo 97 equal 44. The equivalent all-zero synthetic account
uses `SA1000000000000000000000` (remainder 1). Only the simulator allowlisted
literal, HTTP fixtures and local setup documentation changed. Customer validation
accepts general valid SA IBANs; it has no synthetic allowlist. Existing canonical
examples are preserved unchanged and this discrepancy is documented here.
Dashboard/local COD reruns must use the corrected value with
`SYNTHETIC TEST HOLDER`. No real bank account or transfer was used.
Current simulator domain Git source fingerprint: `de0774b11cf64b318be066e1b8ca1fb4573940c6`.
The HTTP adapter remains `ff6de95fedf9eb3b7b4c6e68c7b37cd860e5a0ab`.

### Verification

- Focused simulator plus customer, legacy return, guest tracking, country-feature
  and localization command: **121 tests passed, 0 failed**. This includes 14 new
  customer parser/validation/transport/security tests and the previous 56
  calculator/domain/HTTP/mock tests. The unrelated historical 69 failures were
  not investigated or repaired.
- Full repository ESLint: passed with no warnings. Standalone `tsc --noEmit`
  and production-build TypeScript: passed. `git diff --check`: passed.
- Production `next build --webpack`: passed, including all four new pages and
  the evidence boundary, against a dedicated loopback simulator. The default
  Turbopack attempt failed before compilation due to this machine's unconfigured
  Node shim in the CSS subprocess. No project bundler configuration was changed.
  Production correctly rejects RAFAL_MULTI_COUNTRY_MOCK=1; successful build uses
  0 while the API URL remains loopback.
- Chromium runner: `node tests/e2e/partial-returns-customer.mjs`, plus `--cod`.
  It starts dedicated processes, uses localhost:3108 and the existing isolated
  Next output directory, provisions guest proof through IPC/HttpOnly cookies,
  and tears down its own processes. The Dashboard process is not restarted.
- Captured artifacts are in `artifacts/partial-returns-phase03/`: online/COD
  request and submitted desktop PNGs and guest mobile RTL PNGs. Desktop and
  mobile screenshots were visually inspected. Browser assertions cover the
  authoritative estimate, reasons, required evidence, upload recovery, preview,
  keyboard confirmation, invalidation, submission, refresh without duplication,
  guest proof, mobile overflow and foreign/anonymous access denial.
  The signed-in online run also drops the successful C5 response, verifies the
  locked ambiguous state and explicit same-command replay with two synchronous
  submit attempts; the ledger still contains exactly one return. Upload removal
  and re-upload passed in both tender flows.
  Final isolated `--guest-only` run passed two-tab conflict reconciliation with
  preserved notes and cleared confirmation. Tabs are explicitly activated before
  interacting; receipt navigation allows local cold-compilation time. Earlier
  combined-run timeouts were corrected in the harness. No application workaround
  was introduced for those browser timing/locator failures.
- Canonical requirements and contract retain the approved LF-normalized hashes
  recorded above. No canonical edit, commit, push or merge was performed.

### Remaining limitations and manual QA

Production guest verification, durable/private evidence storage and scanning,
bank encryption/retention, notification delivery and Laravel/payment/Odoo work
remain with the existing production owners. Local implementation does not certify
those systems. Full customer tracking/cancellation is intentionally not present.
Real HEIC rendering, screen-reader announcements, tablet layouts, physical touch
devices and slow-network layout/performance still require manual verification.
Browser proof uses synthetic pixels and bank details only.

## Phase 07 customer tracking and cancellation

2026-12-09. Starting clean HEAD: `b6f4ad42671208e0a7c9f8a95bc03a2fdb7f7f24`.
US-158 and the targeted Phase 03 follow-up were separately authorized. This phase
extends existing features; no Dashboard, simulator, canonical artifact, dependency
or production service was changed. Changes remain uncommitted.

### Source paths and routes

- `src/features/order-returns/api/partial-return-dto.ts`: extends the existing
  customer parser with C2 summaries/pagination, complete safe C3 history, decisions,
  receipt/exclusions, successful refund breakdown and capabilities. Legacy has its
  own strict branch; unknown lifecycle is readable but never cancellable. Private
  audit, attempts, gateway details and raw banking fields are not copied.
- `server/partial-returns.server.ts` and `server/partial-return-actions.ts`: C2/C3
  collection/detail reads, stable historical joins and order/country checks; C6
  cancellation with original command key and explicit versions. Reads remain
  no-store; mutations never retry automatically.
- `components/customer-return-history.tsx`, `return-history-view.tsx`,
  `return-order-label.tsx` and `utils/return-tracking.ts`: server-loaded history,
  local interaction state, five-record server pages, linked-record highlighting,
  safe four-stage progress and the existing ConfirmDialog for cancellation.
  C1 remains the sole creation authority. Cancel success/conflict refetches C1/C2/C3;
  the parent no-store order projection is refreshed after command resolution.
  Ambiguous outcomes retain the same command/body and require an explicit retry.
- Existing `src/features/orders/api/{orders-dto,parse-orders-dto,orders-mapper}.ts`
  and order types retain additive O1 projections. `order-list-item.tsx`,
  `order-details-content.tsx`, `order-items.tsx`, `order-payment-summary.tsx` and
  `order-details-view.tsx` render independent return labels, refunded line counts
  and cumulative refunds. The original paid total is unchanged.
- Account order detail is still
  `/sa-en/account/orders/{orderNumber}` (Arabic `/sa-ar`). Its return history sits
  between products and payment/address cards, matching the inspected original
  `references/designs/order-details-partially-returned.png`. Phase 03 creation
  remains available alongside previous returns when C1 permits it.
- Authorized guest history is on the existing `/sa-en/track-order` result, using
  `guest-order-lookup.tsx`, `guest-order-result.tsx` and the existing lookup boundary.
  Only a successful authorized C1/history read supplies history; ordinary lookup
  does not grant C2/C3/C6 access. A failed authorized history load has retry feedback.
  All subsequent actions recheck the existing protected guest grant. Refresh after
  cancellation also reloads the guest order projection.
- `src/features/notifications/api/return-notification-destination.ts` validates the
  accepted destination object and resolves the order's country plus current
  language. Account destination:
  `/account/orders/RF-10517?return_id=201#return-201`; guest destination:
  `/track-order?order=RF-10519&return_id=201`, still requiring verification.
  A linked record outside the current server page is fetched through authorized
  C3 and highlighted, not found by loading the entire history. No arbitrary URL
  or credential is accepted. The existing empty-only inbox parser is unchanged;
  production populated-envelope wiring and notification delivery remain pending.
- Existing Arabic/English account messages cover statuses, terminal outcomes,
  instructions, cancellation, errors and pagination. No separate notification
  provider or new authentication mechanism was added.

### US-158 acceptance evidence

| Criterion | Implemented / verified result |
| --- | --- |
| AC-01 | Browser: R1 settled 162 SAR, O1 partial label, X refunded 2/5, safe mada mask and date; original order total remains 700 SAR. |
| AC-02 | Browser: partial approval preserves requested/approved/rejected counts, customer-safe rejection reason and instructions. Parser tests also cover these fields. |
| AC-03 | Browser: confirmed cancellation, ambiguous-response same-key replay and synchronous double-click guard; canonical Cancelled history and C1 creation eligibility restored. No optimistic quantity release. |
| AC-04 | Capability and Requested status both required. Browser review-vs-cancel race reconciles Partially approved, displays feedback and removes cancellation. |
| AC-05 | O1 parser tests cover full/partial/processing/none without recomputing labels. Existing actual HTTP full-settlement regressions remain green. Browser verifies partial label in account list and detail. |
| AC-06 | Customer deep-link destination and authorized out-of-page record highlight implemented and browser-tested. Real SMS/push/email delivery and populated notification-envelope integration are backend dependencies; full delivery acceptance is not claimed. |
| AS-01 | Actual staff HTTP review wins the browser cancellation race; server state is reloaded and the request is not silently resubmitted. |
| AS-02 | Actual synthetic refund failure remains Received plus customer-safe processing; successful fresh staff attempt shows the actual settlement. Internal diagnostics are not rendered. |
| AS-03 | Browser: existing protected guest lookup renders the same history, cancels and restores creation. Grant revocation removes protected history on refresh. Existing HTTP tests cover wrong order/country, expiry and account/guest isolation. |

All seven states have progress tests. Rejected/Cancelled do not mark future stages
complete. Refund is complete only with a successful settlement; received exclusions
and shortages remain backend-owned. Existing domain/HTTP regressions cover sequential
returns, rejection/cancellation release, retained units, expiry and zero availability.
Legacy history retains its actual reason/comment/decision without manufactured
quantity or monetary values. Only five summaries plus their details are requested
per page, with one additional C3 read for an out-of-page notification target.

### Targeted Phase 03 follow-up

- Confirmed defect fixed: `ApiError`/`http-client.ts` previously dropped canonical
  `field_errors`; the form only used positional paths. The additive `fieldErrors`
  metadata now reaches the server boundary, which emits only validated stable
  `order_line_id` values. The form prefers those IDs, retaining indexed-path
  fallback only for older responses without them. Regression proves reordered
  field identity and that backend message content does not cross this boundary.
- `ReturnEvidenceInput.onSessionLoss` was already connected to the parent. No
  replacement upload architecture was needed. Chromium verified DELETE 403 and
  upload after the account cookie was removed: banking fields clear and submission
  becomes disabled. Actual local API unauthorized handling is exercised for upload.
- Chromium verified HEIC authorized download fallback, fifth-file rejection,
  exact 5,000,001-byte rejection, recoverable deletion failure and successful retry.
  These use synthetic signatures/bytes; real-device HEIC decoding remains manual QA.
- Integration defect found during C6 browser verification: the existing country
  transport matcher did not yet include `returns/{id}/cancel`. Its narrow extension
  now preserves the country header. A focused SA/AE transport regression covers it.

### Executed verification

- **166 tests passed, 0 failed, 0 skipped**: prior 121 focused tests, 16 new tracking
  tests and 29 order-filter/timeline, whole-order cancellation and notification
  regressions. No investigation of the historical unrelated 69 failures.
- `node tests/e2e/partial-returns-tracking.mjs`: passed against dedicated native
  simulator/Next processes on localhost:3109. Staff review/receipt/refund fixtures
  use real HTTP operations, including deliberate first-attempt payment failure.
  Includes account list/detail, partial approval, replay/double submit, review race,
  pagination, linked older record, legacy, Arabic RTL at 390px, protected guest
  cancellation and grant revocation.
- `node tests/e2e/partial-returns-tracking.mjs --evidence`: passed the targeted
  upload/deletion checks above. Test processes are torn down; no shared Dashboard
  process is reset. Deliberate interrupted requests can emit development-server
  aborted-stream diagnostics; both successful launcher runs exited 0.
- Screenshots are device-local, outside the product diff, in
  `%TEMP%/rafal-phase07-browser/`: `partial-return-desktop.png`,
  `partial-approval-mobile-rtl.png`, `guest-cancelled-mobile.png` and
  `evidence-session-expiry.png`. Desktop/mobile captures were inspected separately
  from unit evidence. Synthetic historical image URLs remain null.
- Full repository ESLint and standalone TypeScript checks passed. Production
  `next build --webpack` passed (95 static pages) against a dedicated loopback
  mock with production fixture bypasses disabled. The default Turbopack attempt
  failed because its child process resolved the machine's unconfigured Node shim;
  this environment limitation is not counted as a passing build.
- `git diff --check` passed. The final lifecycle browser rerun also passed after
  the guest error-feedback, deep-link state and fulfillment-label corrections.
- Canonical requirements and RC.2 contract keep their approved LF-normalized hashes
  above. No changes to the shared simulator or canonical financial policies.

### Readiness and remaining manual QA

Ready for separately authorized Phase 08 final integration with the Dashboard
consumer. Its UI was not used or modified; local lifecycle preparation used HTTP.
Production guest verification, durable evidence security, banking safeguards,
real payments/Odoo and SMS/push/email delivery retain their existing owners.
The notification consumer helper/destination is ready, but the current inbox has
no verified populated-envelope contract and was not expanded speculatively.

Manual QA: compare real historical imagery and multi-record content to the original
reference; test physical touch/tablet widths, screen-reader progress/error/dialog
announcements and focus restoration, reduced motion, HEIC on actual devices, and
throttled/interrupted network behavior. For cancellation, test Requested → dialog
→ Escape/keep, confirm, lost response → explicit same-command retry, and review in
another session before confirmation. On a notification URL, verify the highlighted
record after login/guest verification, including an older page. Validate production
notification delivery separately; it is not covered by local simulation.

## Boundaries and next task

No production Finance, Security, PO, Laravel, Odoo or payment acceptance is implied.
P-01–P-17 remain with their recorded owners. The service has process-lifetime
idempotency and bounded bytes, not durable transactions/storage, malware decoding,
real guest verification, bank encryption/retention or provider reconciliation.
Image checks validate supported signatures and bounds, not image safety.
New financial policies, loyalty/affiliate adjustments, credit notes and new
multi-country refunds remain deferred. Existing unrelated order fixtures are not
backfilled into the partial-return financial model.

Stop after Phase 07. Phase 08 final integration requires separate authorization.

### Manual QA Needed

- In Dashboard, exercise manager → assigned warehouse → finance against the same
  running service; refresh between transitions and verify role/country switches.
- Verify the new negotiated consumer's display of partial approvals, shortages,
  exclusions, failed/unknown attempts and masked COD data. Check S10 data never
  enters persistent/query caches or browser logs.
- Run the dedicated browser launcher above with online and COD modes. On
  `/sa-en/account/orders/RF-10517/returns/new`, select X quantity 2 and
  no_longer_needed: expect 162.00 SAR. Select one Y with engraving_error: sending
  must remain blocked until a photo uploads and confirmation is checked.
- Test four images, a fifth rejection, a 5,000,001-byte rejection, real HEIC
  download fallback, deletion failure/retry and session expiry during upload.
  Confirm file IDs, not local URLs, are sent; evidence requires authorization.
- On mobile/tablet, test `/sa-ar` RTL and `/sa-en` LTR, physical touch steppers,
  tab order, focus on errors, screen readers and reduced-motion preference.
  Inspect pending/failed network states and layout stability under throttling.
- Edit quantity/reason and observe a new estimate; edit notes/evidence/COD and
  observe only confirmation invalidation. Race two tabs and verify authoritative
  conflict feedback, preserved input and no automatic changed-request replay.
- In COD mode use only `SA1000000000000000000000` and `SYNTHETIC TEST HOLDER`.
  Confirm bad checksums are rejected, bank input clears after success/session
  denial, and the receipt can refresh without another request.

## Phase 08 — cross-application verification and targeted stabilization (2026-12-09)

Authoritative evidence, scenario results, all six stories' AC/alternative coverage,
executed commands, defects and final verdict are maintained in
[the single Phase 08 QA matrix](phase-08-qa.md). Dashboard references that same matrix.

Storefront started clean on `dev` at `780f94c855af9df5ea082f3453d79740a001bf56`;
Dashboard started clean on `dev` at `526db6772b536a2349358b03ebbbfc056685ec30`.
Tested revisions are those HEADs plus the uncommitted Phase 08 diffs documented in
the matrix. No commits, branch changes, pushes or merges were performed.
The shared native simulator's seven-file LF-normalized SHA-256 is
`35558ac9518e1081f9447e3ffc9635a3e32c5b044b0d7c27387847866fab0028`.
Both canonical requirements/RC.2 hashes remain unchanged in both repositories.

The actual four-actor browser journey and sequential R1/R2/R3 passed: 162.00,
378.00 and 135.00 SAR; cumulative 675.00 against unchanged paid 700.00, with no
shipping refund or duplicate success. Separate necklace/COD fee examples settled
175.00/190.00 correctly. Browser evidence also covers failed/unknown/processing,
lost-response recovery, exact frozen-command replay, competing finance tabs,
protected COD, receipt evidence, exclusions/S8 and customer tracking. Layered
HTTP/component tests cover authorization, caps, zero-value units, stale versions,
reveal expiry/destination revision, sensitive-state cleanup and historical facts.

Confirmed fixes: P08-01 Storefront low-severity raw terminal status labels;
P08-02 Dashboard low-severity equivalent labels; P08-03 Dashboard medium-severity
fractional VAT rate shown as 0.15% instead of 15%. Monetary facts and policy are
unchanged. Storefront adds isolated startup-only worked-example fixtures, shared
browser orchestration and financial/security regression assertions.

Final focused Storefront tests: 144 passed. Broad Storefront: 928 passed / 70
failed; 69 match the previous baseline identities, and the additional product
review/Intl-provider failure reproduces from an untouched current HEAD snapshot.
Dashboard Returns/Orders/Warehouses: 412 passed / the same three historical
warehouse-management failures; shared HTTP: 12 passed. See the matrix for build,
lint, typecheck, browser commands and exact test-layer limits. No broad green
regression claim is made.

### Manual QA Needed

Physical touch devices, actual screen readers, real-device HEIC, final Product
Owner approval of the consolidated request layout, and broader slow-network
permutations remain unexecuted. Production notifications, guest proof, secure
storage/banking, durable financial transactions, provider reconciliation and
Phase 1 Odoo receipt integration remain owner/backend dependencies. P-16 remains
open: local R2 VAT 49.31 does not amend source 49.30 or constitute Finance approval.
Product Phase 2 is excluded. Phase 09 has not started.

Final static checks: Storefront full ESLint, standalone TypeScript and Webpack
production build (95 static pages) passed. Dashboard changed-file formatting/lint,
TypeScript and Vite production build passed with the existing chunk warning.
Both diffs pass whitespace validation. Final customer browser and scoped runner
lint passed; temporary screenshot artifacts are excluded from the product diff.
**Phase 08 accepted for local simulator scope; ready for separately authorized
Phase 09 Backend Handoff**, with the manual/production exclusions above.

## Phase 09 — final backend integration handoff

Completed 9 December 2026 for the authorized documentation/integration-artifact scope. Phase 08 remains accepted for local simulation; production readiness is not complete. Storefront owns the [backend handoff](backend-handoff/README.md). It includes the implementation guide, 25-operation inventory, lifecycle/permissions, financial/security specifications, 50-request Postman collection and empty environment, frontend migration guide, 43 AC/15 alternative checklist, 18-owner-decision register and validation report.

Entry revisions (both clean, containing Phase 08): Storefront dev `5beb4bbc86649c34448353eaeba00b328ab29943`; Dashboard dev `59f4f500be68c199ba7c2aef22547b19dbf6ca09`. No Phase 09 runtime changes or new broad QA revision. The targeted handoff checks use those runtime revisions and the working-tree documentation: Postman CLI 1.73.0, 50 requests linted with zero errors/warnings; one fresh shared simulator lifecycle, 13 requests/30 assertions passed; calculator 10/10 passed. Artifact validation checks exact paths, JSON/scripts, links, credentials and coverage. Portable export additionally repeats the dependency-free calculator checks and validates its manifest.

Unchanged canonical LF-normalized SHA-256 in both repositories:
- PR-REQ-0.1.0: `92F39314E44314EFCEDA8565D78B0D0D4A254C566205A422B1EB39217E8BB664`.
- PR-API-0.1.0-rc.2: `8C3C1F1369F398EE9D69C4E59ED04B27CF1F2F6C0EE257F6B8221E0DEA05291E`.

The external ZIP is `rafal-partial-returns-backend-handoff-2026-12-09.zip` in the task's temporary export directory, not a repository artifact. It contains explicitly labelled portable sharing views, exact canonical text snapshots, the Phase 08 matrix, runnable financial evidence and a SHA-256 manifest. Original artwork/DOCX is omitted because profile/contact/media metadata is not certified fictional; requirements text is complete. See the handoff validation report for scope and privacy handling.

H-01 (conflicting warehouse line completeness) and H-02 (invalid canonical S10 positive IBAN example) require Backend/Security clarification; canonical artifacts are unchanged. P-01–P-17 and UX-01 remain open, including P-16 source VAT 49.30 versus local 49.31. Backend production schema/locking/auth/evidence/banking, provider reconciliation, notifications and Phase 1 Odoo receipt remain dependencies; Frontend guest proof integration and production confirmation copy need approved contracts. Product Phase 2 is excluded.

Historical broad failures remain Storefront 70 (928 pass), Dashboard three (412 pass); focused evidence remains Storefront 144, Dashboard Returns/Orders 374, shared HTTP 12 and ten browser modes. No broad suite was repeated.

### Manual QA Needed

Physical touch devices, screen readers, real-device HEIC, broader slow-network permutations and Product Owner layout approval remain. Backend/QA must execute staging, provider-sandbox, concurrency/recovery and security acceptance; Finance/Security/Product/Operations must provide the approvals listed in the register. No commit, push, merge, deployment or phase after Phase 09 was performed.

## Phase 09 â€” final backend integration handoff

Completed 9 December 2026 for the authorized documentation/integration-artifact scope. Phase 08 remains accepted for local simulation; production readiness is not complete. Storefront owns the [backend handoff](backend-handoff/README.md). It includes the implementation guide, 25-operation inventory, lifecycle/permissions, financial/security specifications, 50-request Postman collection and empty environment, frontend migration guide, 43 AC/15 alternative checklist, 18-owner-decision register and validation report.

Entry revisions (both clean, containing Phase 08): Storefront dev `5beb4bbc86649c34448353eaeba00b328ab29943`; Dashboard dev `59f4f500be68c199ba7c2aef22547b19dbf6ca09`. No Phase 09 runtime changes or new broad QA revision. The targeted handoff checks use those runtime revisions and the working-tree documentation: Postman CLI 1.73.0, 50 requests linted with zero errors/warnings; one fresh shared simulator lifecycle, 13 requests/30 assertions passed; calculator 10/10 passed. Artifact validation checks exact paths, JSON/scripts, links, credentials and coverage. Portable export additionally repeats the dependency-free calculator checks and validates its manifest.

Unchanged canonical LF-normalized SHA-256 in both repositories:
- PR-REQ-0.1.0: `92F39314E44314EFCEDA8565D78B0D0D4A254C566205A422B1EB39217E8BB664`.
- PR-API-0.1.0-rc.2: `8C3C1F1369F398EE9D69C4E59ED04B27CF1F2F6C0EE257F6B8221E0DEA05291E`.

The external ZIP is `rafal-partial-returns-backend-handoff-2026-12-09.zip` in the task's temporary export directory, not a repository artifact. It contains explicitly labelled portable sharing views, exact canonical text snapshots, the Phase 08 matrix, runnable financial evidence and a SHA-256 manifest. Original artwork/DOCX is omitted because profile/contact/media metadata is not certified fictional; requirements text is complete. See the handoff validation report for scope and privacy handling.

H-01 (conflicting warehouse line completeness) and H-02 (invalid canonical S10 positive IBAN example) require Backend/Security clarification; canonical artifacts are unchanged. P-01â€“P-17 and UX-01 remain open, including P-16 source VAT 49.30 versus local 49.31. Backend production schema/locking/auth/evidence/banking, provider reconciliation, notifications and Phase 1 Odoo receipt remain dependencies; Frontend guest proof integration and production confirmation copy need approved contracts. Product Phase 2 is excluded.

Historical broad failures remain Storefront 70 (928 pass), Dashboard three (412 pass); focused evidence remains Storefront 144, Dashboard Returns/Orders 374, shared HTTP 12 and ten browser modes. No broad suite was repeated.

### Manual QA Needed

Physical touch devices, screen readers, real-device HEIC, broader slow-network permutations and Product Owner layout approval remain. Backend/QA must execute staging, provider-sandbox, concurrency/recovery and security acceptance; Finance/Security/Product/Operations must provide the approvals listed in the register. No commit, push, merge, deployment or phase after Phase 09 was performed.
