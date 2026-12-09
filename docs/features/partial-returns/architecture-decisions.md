# Partial Returns — architecture and decision register

Version: PR-DOC-0.1.0 · 2026-12-09 · Phase 01-E acceptance checkpoint.

This records the technical direction selected by the user's Phase 00 engineering review and the Phase 01-E acceptance checkpoint. It supersedes the audit's provisional simulation alternatives for planning. It does **not** approve pending production business policies or authorize production implementation.

## Selected technical decisions

| ID | Selected direction | Rationale and trade-off |
| --- | --- | --- |
| T-01 | Extend `src/features/order-returns`; retain App Router/server-first architecture and existing server/HTTP boundaries. | Reuses existing authentication, parsers, errors and presentation. Legacy reason-only contracts still need intentional migration. |
| T-02 | Reuse UI primitives, tokens, localization, handwritten validation and existing test conventions. Keep adapters thin. | Avoids parallel component/form/state systems; a feature-local upload UI may still be needed. |
| T-03 | Extend `scripts/storefront-mock.mjs`; Storefront owns the shared simulation. Both Storefront and Dashboard consume the same order/return state over HTTP. | Smallest existing operational foundation. Current separate fixture stores must be reconciled; running one process alone does not guarantee shared records. |
| T-04 | Minimal in-memory state and deterministic fixtures; browser refresh preserves state while the process runs. No persistence across restarts required. | Repeatable development without a database; restarting intentionally resets the scenario. Both applications must address the same process. |
| T-05 | No Express, MSW, JSON Server, database, WebSockets, polling infrastructure or third repository. | Bounds complexity and cleanup. Screens can reload/refetch through existing interactions; no unapproved real-time infrastructure. |
| T-06 | One authoritative US-160 calculator in the simulation, integer minor units and explicit rounding; eventually Laravel replaces it. | Consistent request/review/final amounts. No refund math in Storefront or Dashboard components; decimal input parsing, rational allocation and final-remainder rules must be tested. |
| T-07 | Preserve Checkout, Orders, authentication and country isolation. | Shared simulation changes must not break established flows; test historical currency and active-store differences explicitly. |
| T-08 | External integrations represented only by minimal synthetic events; no real payment providers or real banking information. | Demonstrates lifecycle without building a second production backend. Synthetic outcomes do not certify production integrations. |
| T-09 | Preserve legacy compatibility without fabricating absent line data. | Old single-return records remain recognizably legacy. Do not infer quantities, paid allocations or histories from product IDs/current catalogue data. Backfill requires separate decisions. |

Production remains Laravel-authoritative. The selected stateful simulation is a narrowly bounded development exception; it is not a permanent BFF or approval to move financial business logic into Next.js. Feature/UI code must consume HTTP DTOs, never import simulation fixtures/calculators. Switching to Laravel should preserve approved consumers.

## Alternatives considered

Product-phase clarification (BR-16, US-136): production Odoo return creation on confirmed warehouse receipt belongs to **Product Phase 1**, routing sellable units to stock and damaged units to the damaged-returns location; nonmatching units are not sent. Odoo credit notes on refund belong to **Product Phase 2** (US-084). Both integrations use synthetic events only in the temporary simulator. Simulation scope does not defer the production receipt integration. Product phases are distinct from the engineering execution phases 00–09.

| Alternative | Outcome / trade-off |
| --- | --- |
| Extend current native Node server | **Selected**. Reuses loopback/CORS/environment boundaries; requires a canonical shared state and bounded modules. |
| Separate shared simulator process/repository | Not selected: duplicates setup/auth fixtures and violates the no-third-repository direction. |
| OpenAPI-generated mock / MSW / JSON Server | Not selected as new runtime infrastructure. A future approved contract can still guide validation, without adding these servers. Static mocks alone do not exercise reservations or races. |
| Independent localStorage mocks | Rejected: cannot provide shared lifecycle, authoritative calculations or secure financial state. |
| Database/persistent service | Not needed; restart persistence is explicitly out of scope. |

## Proposed UX resolution — not a confirmed business change

**UX-01: Prefer the consolidated single-page form in the original references, pending Product Owner confirmation.** Preserve account layout, header/footer/navigation, typography, colors and design tokens. All written Step 1–3 requirements remain mandatory: selection and bounds, per-line reasons/photos/notes, refund review, COD validation, errors and submission checks. Consolidating presentation must not bypass validation or silently remove Continue-step requirements before confirmation.

Preserve the literal three-step flow in requirements.md. Record PO confirmation and any agreed accessibility/focus/error behavior before implementing the final interaction. The screenshots do not specify every mobile, failure or COD state.

## Accepted development-only simulation policies

These choices apply to the local simulator and frontend development. Production decisions remain with their named owners.

- Retain approved-but-unreceived quantities on terminal closure and always retain physically received excluded units. Keep the shortage choice in terminal allocation logic.
- Protect validated low-value line rounding as described in section 8 of the contract. Reject over-cap order totals in full. A zero total with nonexcluded refundable units stays Received with ZERO_VALUE_SETTLEMENT_REQUIRES_REVIEW. S8 applies only when all received units are excluded.
- Use per-line half-up VAT locally. R2 is 49.31 SAR locally and the source example remains 49.30 SAR under P-16.
- Use exact M/F permissions for country reads and W for explicitly assigned warehouses. Seed warehouse assignments, limit read-only financial data to authorized scope and apply no implicit Super Admin bypass.
- Exclude nonmatching units. Use fault-related reasons for personalized products, a two-business-day review SLA and auto-cancellation fourteen days after applicable approval when no receipt is confirmed. Use the bounded staff instruction field for mixed fault. Leave uncertain fees conditional and outside the numeric estimate.
- Use the bounded in-memory evidence policy, synthetic bank information and narrowly authorized finance reveal and transfer recording.
- Provision the protected browser guest fixture through the local test launcher as described in [the contract](api-contract.md#development-guest-browser-fixture).

## Pending business and contract decisions

None of the following is promoted to a confirmed Product Owner decision by the technical selection above.

| ID | Unresolved decision / source | Required owner or review |
| --- | --- | --- |
| P-01 | Production guest-return proof, protected session and order-scoped grant policy. Phase 01-D authorizes the isolated fixture for local browser development. | Backend / security / engineering. |
| P-02 | Review time of two business days and auto-cancellation after 14 days: proposed configurable values, trigger/review calendar and partially approved cases. Source §3.1, BR-14, A3. | PO / operations. |
| P-03 | Engraved/personalized items restricted to Rafal-fault reasons (BR-06, A1); matching published policy. | Rafal management / PO. |
| P-04 | Approved but unreceived units after closure: either retain them to prevent duplicate entitlement, or release only the physically unreceived units after closure while the original eligibility window remains open. Received/excluded units never release. Phase 01-D accepts retention locally. Production selection stays pending (BR-02/08). | PO / operations / backend. |
| P-05 | Nonmatching units excluded by default (BR-08, US-075/159): whether/when staff may override, evidence and permission. | PO / finance / operations. |
| P-06 | Mixed-fault return instructions and collection responsibility where lines require different handling (BR-07/10, US-051). | Operations / PO. |
| P-07 | Historical paid-amount backfill, irreconcilable discounts and finance flagging (US-160 AS-01, A7). No frontend inference. | Tech lead / finance. |
| P-08 | COD bank transfer details, valid bank countries, safe account-holder display, holder validation, protected reveal/step-up, execution capability and retention. SA checksum is required; UAE rules need agreement. Encrypted storage/masking and deletion 90 days after refund remain subject to A4/A6 confirmation. Simulation uses synthetic data only and disables COD execution without the seeded restricted capability. | Finance / data protection / backend. |
| P-09 | Unknown gateway outcome reconciliation, refund idempotency, retry authority and synthetic representation. A known failure and an unknown outcome must not be conflated. | Payments/backend/finance. |
| P-10 | Attachment transport, ownership, authorization, retention, orphan cleanup, retry, content validation and HEIC preview; 4 files/line and 5 MB/file source limits retained. | Backend/security/engineering. |
| P-11 | Confirm seven-day date/window interpretation and submission-only limit (A2). Canonical source currently specifies Asia/Riyadh. | PO / management / legal. |
| P-12 | External collection arrangement and customer-paid shipping instructions (A5); no carrier API added. | Operations. |
| P-13 | Eligibility/status compatibility: backend customer grouping `completed` versus Delivered lifecycle; COD collection condition before Completed; Received → Rejected on all-excluded receipt. | Backend / PO. |
| P-14 | Quote fee estimates before staff fault confirmation, request snapshot freshness, atomic conflicts and duplicate-submit reconciliation. | Finance/backend/engineering. |
| P-15 | Specific-return notification targets and historical cross-country access. Retain current country/session boundaries until agreed. | Backend/engineering. |
| P-16 | R2 worked-example VAT of 49.30 SAR conflicts with US-160 per-line rounding, which totals 49.31 SAR. See calculation below. | Finance/backend clarification pending. |
| P-17 | Low-value sequential refunds can exhaust a line's paid amount before all units settle (for example L=0.02 SAR, n=4). The source formula and cumulative caps yield later zero-value refundable units, but do not define their terminal transition. Local simulation retains Received and requires review rather than fabricating exclusions or provider payment. | Finance / PO / backend. |

Confirmed source PO decisions remain D-01–D-04, dated 30 November 2026: Phase 1 partial returns; order-fee rule; sequential returns with one open; per-line staff review. Source Appendix D O1–O4 remains out of scope: staff-created returns, exchanges, partial pre-shipment cancellation, automated collections/waybills.

## Financial specification discrepancy (P-16)

The preserved R2 worked example refunds 378 SAR and states VAT of **49.30 SAR**. US-160 explicitly calculates and rounds VAT per line:

| Calculation | Rounded VAT (SAR) |
| --- | --- |
| X: 243 × 15 / 115 | 31.70 |
| Y: 135 × 15 / 115 | 17.61 |
| Sum of rounded line VAT | **49.31** |
| Aggregate: 378 × 15 / 115 | **49.30** |

The difference is **0.01 SAR**. Finance/backend must clarify the intended reconciliation between the worked example and explicit calculation rule before treating either as a final shared acceptance value. The **provisional simulation recommendation is per-line half-up rounding**, following US-160; this is not a confirmed specification amendment or authorization to implement the simulation. Preserve both source statements and the original worked example in canonical **PR-REQ-0.1.0**, owned by Storefront. Do not silently adjust a line or its VAT to force the aggregate example to match.

## Phase 01-E acceptance checkpoint

`PR-API-0.1.0-rc.2` is accepted for local frontend development and simulation. The approved LF-normalized SHA-256 is `8C3C1F1369F398EE9D69C4E59ED04B27CF1F2F6C0EE257F6B8221E0DEA05291E` and the candidate Git blob is `3c91a469d9eaf28c1606caaa154792f6c73c280e`. The canonical `PR-REQ-0.1.0` remains byte-for-byte unchanged and its approved LF-normalized SHA-256 is `92F39314E44314EFCEDA8565D78B0D0D4A254C566205A422B1EB39217E8BB664`.

Acceptance is limited to local frontend development and simulation. It is not production backend, Finance, Security or Product Owner approval. Existing local simulation policies are accepted. Production decision owners and pending issues remain unchanged. Dashboard synchronization is being completed separately. Phase 02 implementation requires separate execution authorization.

## Approval gate

The [rc.2 candidate](api-contract.md) has passed the Phase 01-E local acceptance gate. The local defaults above apply for separately authorized implementation. Production approvals remain with the decision owners.
