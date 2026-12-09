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
Only `SA5300000000000000000000` / `SYNTHETIC TEST HOLDER` is accepted as synthetic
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

## Boundaries and next task

No production Finance, Security, PO, Laravel, Odoo or payment acceptance is implied.
P-01–P-17 remain with their recorded owners. The service has process-lifetime
idempotency and bounded bytes, not durable transactions/storage, malware decoding,
real guest verification, bank encryption/retention or provider reconciliation.
Image checks validate supported signatures and bounds, not image safety.
New financial policies, loyalty/affiliate adjustments, credit notes and new
multi-country refunds remain deferred. Existing unrelated order fixtures are not
backfilled into the partial-return financial model.

Next authorized boundary: stop after Phase 02. Phase 03 customer UI, its full new
DTO consumption and browser upload interface require the next execution task.

### Manual QA Needed

- In Dashboard, exercise manager → assigned warehouse → finance against the same
  running service; refresh between transitions and verify role/country switches.
- Verify the new negotiated consumer's display of partial approvals, shortages,
  exclusions, failed/unknown attempts and masked COD data. Check S10 data never
  enters persistent/query caches or browser logs.
- Future Phase 03 UI: Arabic/RTL, mobile/touch, keyboard/focus, reduced motion,
  slow/failed network, evidence preview/download and quote-confirmation invalidation.
  No customer-facing return UI was introduced in Phase 02.
