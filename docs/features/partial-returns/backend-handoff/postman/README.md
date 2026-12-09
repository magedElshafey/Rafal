# Postman import and sequencing

Import `partial-returns.postman_collection.json` (portable Collection v2.1) and
`partial-returns.postman_environment.json`. The user-requested JSON artifacts stay
inside this handoff; no repository-wide Postman workspace was initialized. A v3
migration can be made outside the package for CLI lint; it is not a second source
of truth. No cloud publish/upload is part of this task.

All credential values and base_url are empty. Supply them privately in a local
environment/vault for a disposable authorized target; do not export populated
environments or share CLI reports containing headers/bodies. Customer, manager,
warehouse and finance tokens are distinct. G1's guest_session_token is only a
generic harness placeholder: use the Backend-approved protected cookie/session
adapter in production; no guest Bearer authentication architecture is approved.
Never use grant_id or verification_id as a Bearer credential.

## First runnable sequence

Select only **00 Local X2 lifecycle smoke (fresh online fixture)**, not the whole
collection. It contains 13 ordered requests on a fresh eligible online RF-10517:
C1 → C4 X2 → C5 → manager S2/S3/S4 → warehouse S2/S5 → finance S2/S3/S6 → C3/C2.
It expects 162.00 SAR and 21.13 VAT and a final Refunded customer record. Backend
staging must provision equivalent historical data and current delivery/window;
December 2026 static example timestamps are not a forever-eligible fixture.

Successful responses update versions, return/order/attempt identity and quote
token using **run-local** pm.variables, never persisted environments. For manual
individual Sends, copy safe current versions/token from the immediately preceding
read/quote into private local values; do not assume run-local values survive.
Review quote has no token. Final quote uses the complete received-line exclusion
selection. One-line examples must be expanded for every required line in real data.

Command prerequest scripts generate one UUID per operation in a run unless the
operator supplies idempotency_key. Replaying the same intended command requires
the **same frozen body and same key**. A correction or a confirmed fresh attempt
after definitive failure requires a new key, fresh versions/quote and confirmation.
Never leave one override key active while changing a payload for the same command.
The collection does not retry financial commands automatically.

## Other folders are independent branches

- Customer: C6 only on Requested, before manager review. C2 includes meta.
- Evidence: E1 file picker sends a real local synthetic JPEG/PNG/HEIC; no file is
  embedded. E2/E3 share current purpose/owner authorization. E4 removes staged
  only. Warehouse E1 adds return_id/condition and uses W. Attach returned IDs to
  C5/S5; never copy a different actor's staged ID.
- Guest: establish Backend-approved verified session/proof first, then G1.
  Ordinary lookup is read-only and cannot create proof. No public fixture setup
  request or undocumented `/verify` endpoint is included.
- Manager: negotiated list/detail and review branch of S3; S4 requires every
  submitted line, rejected reasons and instructions where positive approval exists.
- Warehouse: assigned expected S1; S5 once; extras/late parcels use S9, not inflated
  receipt quantities. Set late_parcel only for a cancelled return.
- Finance: final S3 then S6 for positive eligible units. For S8 use a **separate**
  Received fixture, exclusions covering every received unit, and its zero quote;
  it is not the next step after successful S6.
- Reconciliation: read S2, set attempt_id and current versions, then S7 only for
  unknown/processing. 200 resolution can be failed; reread S2. 202 never means paid.
- COD: separate COD fixture; approved capability/step-up, S10, current final quote,
  transfer_record reference/date and actual approved operational confirmation.
  S10 has no saved raw response example and scripts never save/log bank values.
  Do not run S10 with verbose/body reports or synchronize its response.
- Order/profile: preserve O1 envelopes and P1. Legacy: use actual pending legacy
  fixture IDs, not the newly created return. U1 requests are compatibility references
  only and keep existing schemas/permissions. Never PATCH a return lifecycle.

Saved examples are independent **synthetic canonical snapshots**, not responses
guaranteed after the prior request. C1 product IDs, references and versions are
illustrative; stable order_line_id governs the flow. S6/S7 default tests accept
200/202 without asserting that 202 settled; the smoke's final C3 assertion requires
actual Refunded. Negative cases use the acceptance checklist and §11 envelope.

Use local CLI execution with reporting disabled, for example:

```text
postman collection run partial-returns.postman_collection.json -e PRIVATE-LOCAL-ENV.json -i "00 Local X2 lifecycle smoke (fresh online fixture)" --no-report-events --bail --timeout-request 15000
```

`PRIVATE-LOCAL-ENV.json` is deliberately absent from the package. Do not disable TLS
verification for staging. Validation/execution results and unexecuted branches are
recorded in [the validation report](../validation-report.md).
