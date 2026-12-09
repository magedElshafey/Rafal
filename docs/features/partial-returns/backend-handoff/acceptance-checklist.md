# Backend acceptance checklist

Every item below is **pending backend/staging acceptance**. Phase 08 local simulator results are evidence of consumer expectations, not a checked Laravel delivery. Record backend commit/schema version, environment, provider sandbox, actor scopes, date, actual/expected result and sanitized evidence with each sign-off. See [Phase 08](../phase-08-qa.md) for historical executed counts/layer limits.

## Category gates and accountable reviewers

- [ ] **Contract — Backend/API leads:** exact methods/paths/headers/nullable fields/discriminators, pagination, errors and P1/O1/L1/U1 compatibility; H-01/H-02 addressed without silently editing RC.2.
- [ ] **Business — Product/Operations/Backend:** eligibility, all states, reservation/retention, timeout, one-open across legacy, personalisation and exception notes; policy approvals recorded.
- [ ] **Financial — Finance/Payments/Backend:** exact worked vectors, discounts/remainders/fees, historical data, cap and zero-value disposition; P-16/P-17 approved, no false settlement.
- [ ] **Security — Security/Backend:** owner/foreign/gift buyer, guest proof/grant, country, exact permissions/assignment/revocation, no implicit bypass, evidence and protected bank rules.
- [ ] **Integrations — Backend/Payments/Operations:** real provider sandbox/refund recovery, approved COD proof, deduped Odoo receipt/destinations and notification delivery/inbox.
- [ ] **Frontend compatibility — Frontend/QA:** strict real-response parsing, profile/orders, cross-app flow, safe failures, cache/late-response isolation, no runtime synthetic copy or fixture authority in production.
- [ ] **Production readiness — Engineering/Security/Finance/Product:** durable recovery/observability, retention/deletion, migration/rollback, physical-device/accessibility and owner sign-offs; no unresolved release blockers.

## Required adversarial and recovery tests

- [ ] Complete customer→manager partial review→warehouse mixed receipt→finance→customer journey, both apps on one Laravel authority.
- [ ] Sequential RF-10517 162/378/135, cumulative675 against700; necklace175; CODfees190/200; correct original totals and labels.
- [ ] Same-key replay and changed-payload409, two new-key creates/reviews/receipts/refunds, cancellation-versus-review, timeout-versus-receipt, stale versions/quotes and duplicate callbacks.
- [ ] Kill/restart around reservation, provider dispatch, provider success and DB commit; exactly one business settlement and recoverable replay/outbox.
- [ ] Definitive failure, processing, unknown, lost HTTP response, S7 still-unresolved and definitive resolutions; no fresh-key retry before safe failure.
- [ ] Exact150-versus100 cap: full denial, no attempt/payment, one alert even on replay; zero-value nonexcluded remains Received; all-excluded S8 creates no successful attempt.
- [ ] Wrong account/country/warehouse, revoked permission/assignment, session switch during upload/reveal/command, late response, no Super Admin bypass; inspect raw projections and errors.
- [ ] Evidence signature/MIME/size/4-file limits, condition binding, immutable attachment, expired staged content, orphan cleanup, scan failure, HEIC/download and revoked URLs.
- [ ] COD denied without reveal/capability, client/server expiry and destination revision, sensitive memory/cache/log cleanup; approved transfer reference/date and reconciliation.
- [ ] Legacy active blockers and unchanged readers/commands; unavailable historical financial facts fail closed; no inferred migration or frontend backfill.

## All 43 numbered criteria and 15 alternatives

Mapping below is derived from RC.2 §17; the canonical story text remains [requirements](../requirements.md). Deferred rows are explicitly not production Phase 1 acceptance. All other boxes await a Laravel/backend result, even when Phase 08 already passed locally.

| Backend sign-off | Criterion | Required backend behavior / canonical mapping |
| --- | --- | --- |
| [ ] | US-044 AC-01 | C1 deadline visibility; C5 server window validation |
| [ ] | US-044 AC-02 | C4 X2 quote162; UI displays estimate |
| [ ] | US-044 AC-03 | C1 quantities after R1; UI bounds3; C5 revalidation |
| [ ] | US-044 AC-04 | UI selects every available line at full quantity; C5 one request |
| [ ] | US-044 AC-05 | C1 allowed_reason_codes personalized restriction, pending policy |
| [ ] | US-044 AC-06 | UI step validation + C5 evidence; E1 validated upload |
| [ ] | US-044 AC-07 | C1 blocker/open ID; C5 atomic one-open |
| [ ] | US-044 AC-08 | C5 country prefix/checksum validation; COD field errors |
| [ ] | US-044 AC-09 | C5 server reference/status + O1 processing label + C3 receipt |
| [ ] | US-158 AC-01 | C3 refund method162 + O1 line counts/partial label |
| [ ] | US-158 AC-02 | C3 approved/rejected counts/reason/instructions |
| [ ] | US-158 AC-03 | C6 release/label; C1 new eligibility within window |
| [ ] | US-158 AC-04 | capability false after review; server refuses cancel |
| [ ] | US-158 AC-05 | O1 full label when all units refunded |
| [ ] | US-158 AC-06 | Section14 notifications + section15 destination/verified navigation |
| [ ] | US-051 AC-01 | S4 X3/Y1 partial approval, reason for Y1 rejection |
| [ ] | US-051 AC-02 | S4 zero approvals closes/release; no receipt |
| [ ] | US-051 AC-03 | S4 rejection_reason required per rejected line |
| [ ] | US-051 AC-04 | S4 nonblank instructions for positive approvals |
| [ ] | US-051 AC-05 | Reason suggestion false for no_longer_needed; UI template; P-06 mixed case |
| [ ] | US-051 AC-06 | S3 review quote Y1=135; no frontend calculator |
| [ ] | US-051 AC-07 | S4 version/state rejects cancellation winner |
| [ ] | US-075 AC-01 | S5 receipt X3/Y1→Received; manager event |
| [ ] | US-075 AC-02 | S5 missing1, S3 final uses only received; P-04 closure rule |
| [ ] | US-075 AC-03 | Damaged receipt to Odoo damaged-returns, Phase 1 |
| [ ] | US-075 AC-04 | Nonmatching not sent to Odoo, default excluded in final quote |
| [ ] | US-075 AC-05 | S5 line total<=approved; field error |
| [ ] | US-159 AC-01 | S6 original-method162 only after receipt |
| [ ] | US-159 AC-02 | S3 final/S6 X243+Y135=378, no shipping; VAT discrepancy remains |
| [ ] | US-159 AC-03 | Section8 full-fault150+25=175 |
| [ ] | US-159 AC-04 | COD fee excluded from Quote/SuccessfulRefund |
| [ ] | US-159 AC-05 | Exclusion reason and count in S6/C3; never refunded |
| [ ] | US-159 AC-06 | S6 failed attempt/Received; explicit retry after safe failure |
| [ ] | US-159 AC-07 | Execution cap guard/manager alert; no settlement |
| Deferred Product Phase 2 | US-159 AC-08 | **Deferred Product Phase 2** loyalty tender split, section14 |
| Deferred Product Phase 2 | US-159 AC-09 | **Deferred Product Phase 2** affiliate adjustment, section14 |
| [ ] | US-160 AC-01 | Section8 X2=162/VAT21.13 |
| [ ] | US-160 AC-02 | Last X3=405−162=243 |
| [ ] | US-160 AC-03 | Final remainder100−33.33=66.67 |
| [ ] | US-160 AC-04 | Placement discount allocation3.34/3.33/3.33, backend-owned |
| [ ] | US-160 AC-05 | Fee eligibility based on historical confirmed fault/all units |
| [ ] | US-160 AC-06 | Y remainder135; earlier non-fault suppresses fees |
| Deferred Product Phase 2 | US-160 AC-07 | **Deferred Product Phase 2** AED5%, historical country/currency preserved |
| [ ] | US-044 AS-01 | C5 RETURN_WINDOW_EXPIRED even when form/quote previously valid |
| [ ] | US-044 AS-02 | Quantity/version conflict, refresh context, retain draft for correction |
| [ ] | US-044 AS-03 | E1 explicit upload retry; only uploaded/owned IDs satisfy C5 |
| [ ] | US-044 AS-04 | Full-refund label/can_create false; all units no longer available |
| [ ] | US-158 AS-01 | Review wins over cancellation; INVALID_TRANSITION and canonical state |
| [ ] | US-158 AS-02 | Customer processing, safe staff-only failure/unknown attempt |
| [ ] | US-158 AS-03 | Same customer projection through verified guest grant; production verification pending |
| [ ] | US-051 AS-01 | Version conflict blocks second reviewer; no duplicate decision |
| [ ] | US-051 AS-02 | Staff fault independent from immutable customer reason |
| [ ] | US-075 AS-01 | S9 unapproved parcel note, no quantity inflation/refund |
| [ ] | US-075 AS-02 | S9 late parcel on cancelled return, no reopen/receipt |
| [ ] | US-159 AS-01 | Read breakdown via R, execute disabled without F and server denies |
| [ ] | US-159 AS-02 | S8 explicit all-excluded rejection; units retained, no payment |
| [ ] | US-160 AS-01 | Backend approved backfill/finance flag; financial_data_status unavailable |
| [ ] | US-160 AS-02 | C4/S3 reject excessive units; source of truth validates |

## Release evidence still required

Physical mobile/tablet and actual screen-reader QA; real HEIC decode/download; Product Owner consolidated layout sign-off; populated notification envelope and delivery; real guest proof, bank/security and provider/Odoo acceptance. Historical Storefront70 and Dashboard3 unrelated failures remain tracked separately; full regression green is not claimed. Backend/QA must distinguish existing debt from any new integration regression.
