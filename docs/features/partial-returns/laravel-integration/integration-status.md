# Laravel integration checkpoint · 15 December 2026

**I0 is ACCEPTED.** The delivery policy is approved. The next implementation authorization is for the Storefront batch in the [shared plan](implementation-plan.md). Runtime work has not started.

| Baseline | Identity |
|---|---|
| Storefront | dev · `4370d09cabcf0f8f98e420838bb662ad0df4058a` |
| Dashboard | dev · `1ba47443fd5f820c5f1bf233c546571e77271423` |
| Backend reference | [Partial Returns — Integration Guide](integration-guide-2026-12-14.pdf), feature/partial-returns, 2026-12-14 |
| PDF SHA-256 | `117ba0082d22c275a2b17e8ba0695fc040a4fc5cadb79de8ff06f7ac677576e2` |
| Historical baseline | PR-REQ-0.1.0 and PR-API-0.1.0-rc.2; Phases 00–09 preserved. [Phase 08](../phase-08-qa.md) accepted for local simulation; [Phase 09](../backend-handoff/README.md) completed for backend handoff. |

## Tracking

| Batch | Historical increments | Status | Evidence or next action |
|---|---|---|---|
| 1 · Documentation | I0 | ACCEPTED | Shared documentation baseline |
| 2 · Storefront | Applicable I1, I2, I5-A/B | NOT_STARTED | Ready for batch authorization; start with eligibility and the existing order entry |
| 3 · Dashboard | Applicable I1, I3, I4, I5-A, I6, I7 | NOT_STARTED | Documented review, receipt, preview and refund workflows; isolate unsupported commands |
| 4 · Verification and QA handoff | I8 | NOT_STARTED | Focused checks and final production builds; record actual environment and results |

NOT_STARTED means no Laravel implementation under this plan. IN_PROGRESS means authorized work is underway. IMPLEMENTED means the change exists. LOCALLY_VERIFIED means recorded fixture or simulator checks passed. BACKEND_VERIFIED requires actual authorized backend evidence for the named operation and revision. ACCEPTED requires scoped acceptance criteria, evidence and owner disposition; compilation alone is insufficient. BLOCKED records a specific unmet gate independently of implementation progress.

## Evidence and open gates

- I0 evidence comprises repository identity and status, source inspection from the read-only audit, five-page guide extraction and documentation integrity checks. No runtime fixes, application QA, live API requests, payment commands or staging verification in I0.
- [Q1–Q13](backend-clarifications.md) are OPEN. Record answers there and link dated evidence here when a gate changes. No current Laravel operation is BACKEND_VERIFIED.
- Backend internals are tracked for backend/QA verification. Missing essential wire details affect the dependent branch only. Ask the project owner for one specific sample when needed. Record backend defects separately for QA assignment.
- Implementation completion, actual backend verification, QA handoff and production acceptance are distinct. Financial mutation testing requires an authorized test environment; settlement requires backend confirmation.

## Remaining manual QA

All Laravel staging, browser and provider-sandbox QA is outstanding. Check normal and direct customer/staff/warehouse entry, cold receipts, guest read-only behavior, notification links, multi-warehouse pagination, returned versus cancelled orders, Arabic/English, RTL, desktop/mobile, keyboard/focus, screen-reader feedback and reduced motion. Exercise slow multipart transfer, offline/lost acknowledgement, expiry, concurrent tabs and authorized financial recovery. Record tested revisions, redacted evidence, environment and owner acceptance.
