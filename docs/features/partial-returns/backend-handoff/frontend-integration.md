# Transition from simulator to Laravel

This is a future staging/rollout procedure, not an environment change performed by
Phase 09. Obtain actual approved API bases, auth/country behavior and provider
sandbox ownership from Backend. Existing suffixes are relative to those bases;
do not duplicate `/api` or `/v1`.

| Application | Existing boundary | Integration action |
| --- | --- | --- |
| Storefront | SITE_URL, server API_BASE_URL in `src/config/server-env.ts`; browser-safe NEXT_PUBLIC_API_BASE_URL in `src/config/client-env.ts` | Set deployment values through existing secret/config management. Server credentials must never become NEXT_PUBLIC values. Site origin remains canonical app origin |
| Storefront transport | `src/lib/api/http-client.ts`, server-api/client-api; order-returns server actions, DTO parsers and evidence route | Preserve locale/country, no-store, errors and no automatic mutation retry; compare real Laravel DTOs with strict parsers |
| Dashboard | VITE_API_BASE_URL; `src/config/axios.ts`, `$http`, country-operation and existing auth/profile | Browser-safe API origin only; preserve existing session and CORS/header behavior; server must accept command headers and multipart |
| Dashboard Returns | `api/partial-returns.service.ts`, `schemas/partial-return.schema.ts`, `partial-return.commands.ts`, `queries/partial-returns.keys.ts` | Keep services + scoped TanStack Query; actor/country/authorization generation isolation and explicit refresh/reconciliation |
| Profiles/orders | P1 return_access; O1 additive return_summary and detail return_lines | Supply verified assignment, capabilities and historical line joins; preserve each existing envelope, order money and fulfillment semantics |
| Legacy | S1/S2 contract=partial_returns_v1; L1 separate old commands | Negotiate mixed unions, retain old readers/rows, reject cross-workflow writes; never make strict fields globally optional |

The current production guest seam needs deliberate implementation after P-01 is
approved: `server/return-guest-fixture.ts` is development-only, and current guest
lookup must not become a return grant by changing only a base URL. Preserve existing
server-held session architecture while integrating the approved proof producer/G1.
This is a production dependency, not a reason to invent a `/verify` API now.

Disable deployment use of RAFAL_RETURN_GUEST_FIXTURE, RAFAL_MULTI_COUNTRY_MOCK,
RAFAL_MAP_E2E and simulator-only RAFAL_RETURN_* settings. Preserve reusable local
tests/simulator in development. Do not point test fixture identities or synthetic
authorization at live services. Build mode must reject fixture cookies and mock
startup. Review all deployment configuration, not just UI-visible flags.

## Synthetic-only copy requiring production review

Dashboard `src/modules/return-requests/locale/en.json` and Arabic counterpart have
`refund.confirmHelp` (local synthetic financial outcome), `refund.transferConfirmed`
(locally simulated transfer; no real bank transfer), and `refund.transferRequired`
(explicit simulated-transfer confirmation). Confirm exact key nesting in the pinned
source when editing. Finance/Security/Product must approve real transfer intent,
step-up and confirmation wording before enabling production money. Do not simply
remove the word “synthetic” while retaining an unapproved operational workflow.
No copy/runtime change was made during this handoff.

## Staging compatibility gates

1. Deploy negotiated read/profile/order extensions before new writes; validate
   owner/foreign/guest/M/W/F profiles and the strict unions in both apps.
2. Verify actual country/locale headers, cookie/Bearer ownership, CSRF/origin/CORS,
   command keys and binary errors. Confirm safe structured errors, nullability,
   decimal formats, pagination/order and status projections.
3. Run disposable Laravel fixtures through C1→C4→C5→S4→S5→S3→S6→C3/O1 and the
   cancellation, exclusion, COD and reconciliation branches. Both apps must point
   to the same staging authority. Run original Phase 08 browser/HTTP tests adapted
   only for approved staging fixture provisioning; never seed live credentials.
4. Test process/DB/provider restart, provider acceptance followed by timeout,
   duplicate callbacks, authority revocation, real private storage and Odoo retry.
   Repeat physical-device/screen-reader/HEIC and Product Owner layout acceptance.
5. Obtain the checklist sign-offs and resolve blocking policy/contract questions.

On mismatch, capture a sanitized method/path/status, field path, backend revision
and RC.2 section; record a contract issue. Do not weaken parsers, manufacture null
facts/amounts, introduce a BFF or mutate canonical documents to get a green screen.
Have both leads/owners approve a versioned contract change and synchronized tests.

Rollout recommendation: read compatibility first; limited authorized staging cohort;
production capability/write enablement only after all owner gates; monitor safe
latency/error, unresolved attempts, outbox backlog and cap/authorization alerts.
Rollback should disable new writes/capabilities and preserve read/reconciliation
access to existing returns and uncertain attempts. Never erase financial records,
switch to the simulator, replay fresh keys blindly or hide new records behind an
old legacy-only list. Coordinate backend and frontend rollback compatibility.
