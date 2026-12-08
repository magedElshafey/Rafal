# Partial Returns API evidence

Package **PR-DOC-0.1.0** · 2026-12-08 · Storefront audit checkpoint `e3658b0`.

**This is observed repository behavior, not the final shared API contract.** Phase 01 will receive and approve that contract separately. No live Laravel/Postman requests were verified for this document; no Dashboard implementation is asserted. Source requirement: [requirements.md](../requirements.md). Findings: [audit-report.md](../audit-report.md).

## Observed repository contracts

Paths below are relative to the configured backend unless explicitly marked Next.js. They document existing adapters, not proof of deployed backend behavior.

| Method / path | Observed request and response | Source |
| --- | --- | --- |
| `GET /orders/{orderNumber}/return-request` | Authenticated singular return read; decoded `success: true, data: OrderReturnRequestDto`. No collection, line allocation or refund settlement contract. | `src/features/order-returns/api/order-returns-api.server.ts`, `order-return-dto.ts`, `parse-order-return-dto.ts` |
| `POST /orders/{orderNumber}/return-request` | JSON `{reason}` only. Same response envelope; creation boundary expects matching order and pending status. Explicit `retry: false`; accepts cancellation signal. | Same server API; `utils/order-return-contract.ts`; `server/order-returns-boundary.ts` |
| Next.js `POST /api/orders/{orderNumber}/return-request?locale=…` | Existing browser mediation: same-origin credentialed request with `{reason}`; successful browser response `{request: mappedReturn}`. No corresponding browser GET handler is established by this route. | `src/features/order-returns/api/create-order-return.ts`; `src/app/api/orders/[orderNumber]/return-request/route.ts` |
| `POST /orders/lookup` | Existing guest lookup uses multipart order number and email or phone. Returns mapped order details, not a return mutation grant. | `src/features/orders/api/guest-orders-api.server.ts`; guest lookup server boundary |

Order numbers are encoded path parameters, not product IDs. Existing return transport uses the approved `serverApi` infrastructure, server-held authentication and locale headers. Server adapters retain country context through the existing multi-country request boundary. The browser does not receive the server bearer credential.

### Existing singular return DTO

The declared `OrderReturnRequestDto` contains:

| Field | Observed type |
| --- | --- |
| `id`, `order_id` | number |
| `order_number` | string |
| `status` | `pending`, `approved`, `rejected` |
| `reason` | `damaged`, `wrong_item`, `not_as_described`, `changed_mind`, `other` |
| `comment`, `decision_note`, `decided_at` | string or null |
| `decided_by_admin_id` | number or null |
| `created_at`, `updated_at` | string |

The current create DTO has exactly one field, `reason`; its validator rejects extra keys. Declaring comment/decision fields on the response does not mean customers can submit notes through the current create contract. The parser and boundary validate response structure and identity; current fields must not be reinterpreted as a line-aware collection.

### Existing boundary and error semantics

- Customer eligibility currently depends on the existing completed customer status and `canRequestReturn`. This is not the new seven-day/delivered-quantity eligibility contract.
- Current rendering chooses create or singular history; it does not support simultaneous previous-history plus another eligible request.
- Existing Next.js mediation uses private/no-store responses; invalid input and upstream failures are normalized to safe errors. Unauthorized handling clears the server token; rate limits, disallowed operations, invalid upstream responses and service failure remain distinct outcomes in the existing route.
- Preserve centralized HTTP timeout/GET retry behavior. Mutations must not acquire automatic retries. New duplicate-operation or reconciliation behavior requires the approved shared contract.
- Existing country route/API admission is narrow. New return routes cannot be assumed allowed merely because the order detail is allowed.
- Existing mock order handlers do not implement the full return lifecycle. Native server fixtures and checkout order state are currently separate; they are not evidence of an already working shared simulation.

## Supplied Postman references — unverified

The previous audit context named these requests:

- `GET /orders`
- `GET /orders/RF-10064`
- `POST /orders/lookup`
- `POST /orders/:orderNumber/verify`
- `POST /orders/:order/return-request`
- `GET /orders/:order/return-request`

These are supplied references, not an imported/executed collection or an approved Partial Returns contract. Repository overlap with a listed path verifies only local usage. No assertion is made about deployed payloads, permissions, response examples or verification granting guest-return authority. The sample order number is an audit reference, not a credential or tested live order.

## Phase 01 contract gaps

These are capabilities requiring agreement, **not proposed final endpoint URLs**:

| Capability | Required agreement |
| --- | --- |
| Return eligibility | Authoritative deadline/timezone, received/delivered/available quantity semantics, one-open request and reason/engraving restrictions. |
| Historical pricing / estimate | Paid line allocation, tax, discounts/engraving, rounding/remainder, fee eligibility, quote validity and stale-estimate behavior. |
| Create and submission receipt | Line IDs/quantities/reasons/notes/photo references, ownership, duplicates, atomic concurrency, return number and summary. |
| Collection/detail and legacy | Multiple sequential returns, independent statuses, timelines, returned/refunded totals and explicit legacy records without invented lines. |
| Review and receipt | Partial decisions, staff fault, received condition/exclusions, short receipts, approval closure and permissions/audit attribution. |
| Refund and reconciliation | Authoritative calculator, original tender/COD, cumulative caps, failed/unknown settlement, duplicate operation and reconciliation authority. |
| Cancellation / expiry | Customer Requested-only cancellation, automatic-cancellation setting, quantity release and race handling. |
| Guest access | Production verification/grant, expiry/scope and ownership; lookup data alone is insufficient. |
| Attachments / COD | Transport, content validation, HEIC/size/count, access control, encryption/masking, storage/retention and synthetic-only fixtures. |
| Country and downstream effects | Order currency/country and shared identity isolation; Product Phase 1 Odoo receipt integration for sellable/damaged destinations (BR-16, US-136); Product Phase 2 Odoo credit notes and Saudi-only loyalty/affiliate effects; notification payloads and destinations. All integrations use synthetic events only in the temporary simulator. |

Selected simulation ownership is Storefront native Node HTTP with one in-memory state consumed by both frontends. That decision does not finalize any contract row above. Business questions remain in [architecture-decisions.md](../architecture-decisions.md). No production refund logic belongs in frontend adapters.

## Source integrity

The following hashes compare copied documentation assets with the accessible original attachments. They establish source preservation only, not API verification.

| Copied asset | Bytes | SHA-256 |
| --- | --- | --- |
| references/user-stories-v0.1.docx | 48348 | BDA95017A79A931E0A65231CEFAFD56B8A387BE0E0495B46FA4E858B35FA8064 |
| references/designs/return-request.png | 136410 | 281F82CAEEB660D6BA18DBCC0D66A058EC0CC8CC626CAECEA68D27CF79BE97C5 |
| references/designs/return-request-submitted.png | 73499 | C24E39EFBCF955F72F88942993D44A2AE87B7B04ECEA298B54FCCBC063FA6535 |
| references/designs/order-details-partially-returned.png | 118424 | ADBFE092E446321157441001054392F860E9882D5498E42D585604518EA6DB9B |
