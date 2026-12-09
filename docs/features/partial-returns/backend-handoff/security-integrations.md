# Security, privacy and external integrations

Normative baseline: [RC.2 §§9–15,19](../api-contract.md). Recommendations here must
fit the existing backend architecture; they do not mandate a new auth provider,
storage vendor, queue platform or database schema.

## Production security requirements

- Authenticate with the existing account/staff system; verify buyer/order ownership
  and historical country on every call. Conceal foreign buyer resources with 404.
  Gift recipient or phone/email lookup is not buyer return authority. Keep existing
  CSRF/origin protection for cookie-bound web mutations.
- G1 consumes an independently verified, server-bound proof reference, binding a
  protected session to buyer/order/country/operations/expiry. grant_id is not a
  credential. Proof/session creation, abuse limits and revocation are P-01 gates.
  The local fixture cookie/IPC provisioning is **not a production mechanism**.
- Recheck exact M/W/F and original-warehouse assignment on commands and replay;
  no implicit Super Admin bypass. Revocation must not leave cached authorization
  usable for private reads or financial completion.
- E1 validates signature, MIME, streamed byte count, metadata and ownership.
  Local limits: 5,000,000 bytes/file; 5,100,000 total multipart; four distinct files
  per customer line and locally four per warehouse line across conditions.
  P-10 final production limit/retention policy is open. Reject SVG/HTML, arbitrary
  parts and deceptive filenames. Production needs trusted decoding, malware and
  decompression controls before content is considered safe.
- Use private evidence storage, least-privilege access, safe generated filenames
  and no public object URLs. E2/E3 re-authorize order/line/return/purpose/state.
  E3 returns actual bytes/type/length, private/no-store and nosniff; HEIC uses
  attachment fallback where preview is unsupported. Revoke temporary browser URLs.
- Staged uploads attach atomically at C5/S5; failure leaves them staged. Attached
  content is immutable through E4. Local staged expiry is 24 hours; attached local
  bytes last only for process lifetime. Agree production retention, deletion,
  legal holds and orphan cleanup; do not equate process reset with secure deletion.
- Validate SA format/checksum and nonblank holder (≤70) server-side. Never accept
  a frontend validation result as proof. Store destinations encrypted at rest with
  restricted key access; mask normal DTOs. Non-SA bank rules are not approved here.
- S10 requires F, explicit capability, protected session/approved step-up and
  purpose=refund_transfer on Received COD. Bind reveal authorization to actor,
  session, return, destination revision and expiry. Local reveal is five minutes;
  production capability/session/step-up policy remains P-08. S6 rechecks reveal
  and capability even if the UI already showed details; revision changes invalidate.
- Audit access/action identity/time and safe reason, never full IBAN, credentials,
  private evidence, request bodies containing banking, provider dumps or proof
  material. Redact observability, error reporting, analytics and support exports.
  The proposed 90-day bank deletion is pending owner approval, not a retention law.

## Existing frontend boundaries

Storefront keeps account credentials server-side, uses no-store return reads and
same-origin server actions/evidence mediation. Production guest proof is not wired:
the current guest return adapter is an explicitly gated development fixture.
Bank input/command state clears on success/session loss. Dashboard S10 is imperative
and ephemeral, never a Query/Mutation cache entry. Dismissal, deadline, logout,
authorization generation and country changes clear private state; late responses
are discarded. Evidence object URLs are revoked. Frozen commands cannot replay
after authority changes; refresh can replace replay with trusted reconciliation.
These tested frontend protections complement, not replace, server authorization.

## Integration ownership and acceptance

| Integration | Local evidence | Production responsibility / acceptance |
| --- | --- | --- |
| Original-payment refund | Synthetic success/failure/unknown/processing attempts | Payments/Backend: original tender, provider idempotency, authenticated callbacks/query, crash recovery and exactly-once business settlement |
| Trusted S7 | Deterministic trusted simulator outcome | Backend/Payments: verify provider record; reconcile frozen attempt only; operator escalation while unresolved |
| COD | Synthetic protected reveal + reference/date recording | Finance/Security: approved real transfer workflow/proof and reconciliation; S6 records transfer, never initiates a bank transfer |
| Odoo receipt | Synthetic effect per receipt, sellable/damaged only | Backend/Operations: **Product Phase 1**, one deduped return receipt, original warehouse, sellable stock versus damaged-return location; exclude nonmatching and missing |
| Notifications | Safe synthetic lifecycle effects and frontend destinations | Backend: reliable SMS/push/email and manager delivery with stable effect identity/retry; agreement/testing of populated inbox envelope |
| Manager alerts | Safe failure/unknown/cap events | Backend/Finance: visible actionable queue/notification, dedupe even cap rejection with no attempt; no sensitive diagnostics |
| Account deletion | Return/open/uncertain blockers contribute locally | Backend/Product/Security: approved global cross-country deletion eligibility and retention/financial holds |

Create/review/cancel/expiry/receipt/refund/zero-closure transitions emit the exact
customer/staff effects in RC.2 §14. Receipt delivery failure retries the effect,
not S5 physical receipt. A success notice follows authoritative settlement only;
unknown does not send a refunded notice. Conceptual effect identity is return +
transition/attempt + kind. A transactional outbox is recommended for durable retries.

Destination `{type:"order_return",order_number,return_id,country_code}` is semantic
data, not a URL. Existing Storefront destination resolution selects the localized
account order/return anchor or verified guest lookup. Authentication still applies.
No token in links, arbitrary cross-origin target or automatic country permission
bypass. The populated `/notifications` envelope has not been accepted/verified;
only local safe payload/destination behavior and empty current envelope are evidence.

Refund credit notes, loyalty reversal, affiliate adjustment, new-country financial
execution/banking are deferred Product Phase 2. Do not implement them as Phase 09
handoff work or mistake deferred credit notes for deferred Phase 1 Odoo receipt.
