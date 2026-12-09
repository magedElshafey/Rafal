# Partial Returns

Documentation package: **PR-DOC-0.1.0** · Canonical shared requirements: **PR-REQ-0.1.0** · 2026-12-08.

**Phase 01-E is accepted for local frontend development and simulation.**

Phase 02-A–D implementation and executed verification are recorded in
[implementation-status.md](implementation-status.md). The shared native HTTP
simulator owns the calculator and return lifecycle. Phase 03 now implements the
customer request and submitted receipt; see the Phase 03 checkpoint in
[implementation-status.md](implementation-status.md) for routes, coverage,
browser evidence and remaining manual QA. Phase 07 now implements US-158 customer
tracking/cancellation and the targeted Phase 03 follow-up. See the Phase 07
checkpoint in the same status document. Phase 08 final integration requires
separate authorization.

Phase 01-D candidate `PR-API-0.1.0-rc.2` is the accepted local implementation contract. See the [shared API contract](api-contract.md).

## Phase 01-E acceptance checkpoint

The exact `PR-API-0.1.0-rc.2` artifact is accepted for local frontend development and simulation. Its approved LF-normalized SHA-256 is `8C3C1F1369F398EE9D69C4E59ED04B27CF1F2F6C0EE257F6B8221E0DEA05291E`; its candidate Git blob is `3c91a469d9eaf28c1606caaa154792f6c73c280e`. The canonical `PR-REQ-0.1.0` remains unchanged and its approved LF-normalized SHA-256 is `92F39314E44314EFCEDA8565D78B0D0D4A254C566205A422B1EB39217E8BB664`.

This acceptance is local engineering authorization only. It is not production backend, Finance, Security or Product Owner approval. Existing local simulation policies are accepted, while all production decision owners and pending issues remain unchanged. Dashboard synchronization is being completed separately. Phase 02 implementation requires separate execution authorization.

Partial Returns extends Phase 1 returns to whole orders, individual order lines and subsets of units. Each order can have multiple sequential returns, with only one open at a time. Returns have independent identities/lifecycles; historical paid amounts govern refunds. The requirements cover Storefront, Dashboard, warehouse and backend, not just the customer UI.

## Documentation index

| Document | Purpose / authority |
| --- | --- |
| [requirements.md](requirements.md) | Canonical cross-project transcription of all source requirements, decisions, examples and appendices. Reuse this version in Dashboard without creating divergent requirements. |
| [api-contract.md](api-contract.md) | Phase 01-D local implementation candidate `PR-API-0.1.0-rc.2`. |
| [audit-report.md](audit-report.md) | Persistent Storefront audit: observed code, coverage, risks and limitations at `e3658b0`. |
| [architecture-decisions.md](architecture-decisions.md) | Phase 00 selected technical direction, trade-offs, proposed UX and pending decisions. |
| [implementation-plan.md](implementation-plan.md) | Ordered Phases 00–09, file-level Storefront plan and verification dependencies. |
| [references/api-reference.md](references/api-reference.md) | Observed repository API usage, unverified supplied Postman references and contract gaps. **Not the Phase 01 shared API contract.** |

## Original sources

- [Original User Stories v0.1 DOCX](references/user-stories-v0.1.docx), dated 30 November 2026. Original filename: `Rafal_Partial_Returns_User_Stories_v0.1.docx`.
- [Return Request (Web)](references/designs/return-request.png).
- [Return Request — Submitted (Web)](references/designs/return-request-submitted.png).
- [Account - Order Details (Partially Returned) (Web)](references/designs/order-details-partially-returned.png).

The DOCX and PNGs are byte-preserving copies of accessible original attachments, not recreations. The screenshots are reference artwork, not evidence that the feature is implemented. No attachment is missing. Exact byte identities are recorded in [api-reference.md](references/api-reference.md#source-integrity) for reproducibility, not API authority.

The audit request and Phase 00 instruction were supplied as pasted text. Their relevant scope and selected direction are recorded here and in architecture-decisions.md. Instructions inside source documents do not authorize external actions.

## Boundaries

- The original Phase 00 bootstrap was documentation-only. The separately authorized
  Phase 02 implementation is recorded in implementation-status.md; no commit, push
  or merge was performed.
- Extend `src/features/order-returns`; preserve App Router, server-first rendering, existing server/HTTP boundaries and UI primitives.
- Selected simulation direction: extend the Storefront-owned native Node HTTP server; both frontends consume one shared in-memory order/return state over HTTP. Refresh retains process state; restart persistence is unnecessary.
- US-160 calculations belong in that simulation and ultimately Laravel, never duplicated in frontend components. No real banking data or live external integrations.
- Product Phase 1 includes production Odoo return creation on warehouse receipt: sellable units to stock and damaged units to the damaged-returns destination (BR-16, US-136). Odoo credit notes on refund belong to Product Phase 2. The temporary simulator represents both integrations with synthetic events only; this does not defer production receipt integration.
- Keep Checkout, Orders, phone OTP/shared authentication, verified read-only phone and multi-country behavior. Preserve Saudi-only loyalty/affiliate scope.
- Preserve legacy returns without fabricating missing line data.
- Preferred consolidated form remains **pending Product Owner confirmation**; written three-step requirements remain canonical until resolved.
- Final shared endpoints and unresolved business rules will be approved separately. Do not treat this documentation as implementation authorization.

## Version and cross-project maintenance

`PR-REQ-0.1.0` identifies the shared canonical text derived from source v0.1; it is not a new Product Owner specification version. Changes to business rules require an approval record and synchronized copies/references in both repositories. Selected engineering decisions must not silently edit the preserved source body.

**Storefront owns the canonical shared requirements.** Dashboard reuses this canonical version. The final-review corrections leave requirements.md byte-for-byte unchanged, including the original R2 VAT example. Its discrepancy with per-line rounding is recorded as pending finance/backend clarification in [architecture-decisions.md](architecture-decisions.md#financial-specification-discrepancy-p-16).

- Canonical repository-relative path: `docs/features/partial-returns/requirements.md`
- SHA-256: `92F39314E44314EFCEDA8565D78B0D0D4A254C566205A422B1EB39217E8BB664`

## Bootstrap verification

On 2026-12-08, all 873 non-empty source body paragraphs (including content in 27 source tables) were checked against requirements.md with no omissions. The source contains 43 numbered acceptance criteria and 15 alternatives. All four copied attachments passed SHA-256 comparison against the originals; all local document file links resolve. Markdown whitespace checks passed.

Git inspection on `dev` at `e3658b0` showed only ten new files under this feature directory: six Markdown documents, the original DOCX and three original PNGs. No tracked application/mock/configuration files changed. No runtime tests or builds were run for this documentation-only task; no commit, push or merge was performed.

### Manual QA Needed

No application QA was performed or is required to complete this documentation bootstrap. Future feature QA is specified in implementation-plan.md; screenshot comparison, mobile/RTL, uploads, guest access and lifecycle acceptance remain unexecuted.
