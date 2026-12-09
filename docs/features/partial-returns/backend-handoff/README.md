# Rafal Partial Returns — start here

Handoff PR-HANDOFF-0.1.0 · 9 December 2026. Audience: Laravel, Payments, QA,
Security, Finance, Operations and the Product Owner.

The six frontend stories are implemented and accepted **against the local
simulator**. This package specifies the backend work still required. It does not
certify a Laravel implementation, provider integration or production launch.

## Reading order

1. [Validation and checkpoint](validation-report.md): exact revisions, verification
   limits, export privacy handling and contract clarification blockers.
2. [Canonical requirements](../requirements.md), then the accepted local
   [RC.2 contract](../api-contract.md). Their historical gate wording is preserved;
   Phase 08 acceptance is recorded in the [QA matrix](../phase-08-qa.md).
3. [Decision register](decision-register.md): obtain owner answers before treating
   local assumptions as production policy; P-16 and UX-01 remain open.
4. [Implementation guide](implementation-guide.md),
   [endpoint inventory](endpoint-inventory.md) and
   [lifecycle/permission matrices](lifecycle-permissions.md).
5. [Financial specification](financial-specification.md) and
   [security/integrations](security-integrations.md).
6. [Frontend integration](frontend-integration.md), then import the
   [Postman collection](postman/partial-returns.postman_collection.json) and
   [empty example environment](postman/partial-returns.postman_environment.json).
   Follow [Postman sequencing](postman/README.md); do not run all mutation folders
   against the same return indiscriminately.
7. Execute the [backend acceptance checklist](acceptance-checklist.md) against
   Laravel staging, recording backend build, database, provider sandbox and actors.

## Authority and ownership

Storefront owns this handoff. Dashboard references it. The requirements and RC.2
are unchanged, accepted local inputs, not production-owner approval. New guides
explain implementation and recommendations; they do not supersede either source.
The operation inventory records exact section references, consumer paths and
executable evidence. Repository paths in code spans identify source at the pinned
revision; they are not workstation hyperlinks or a requirement to access a sibling
checkout. The exported package includes the financial evidence needed to run its
standalone calculation checks with Node, without frontend dependencies.

No Laravel schema is presumed to exist. Database designs and transaction/outbox
suggestions are explicitly recommendations. Do not ship the simulator or its
fixture credentials as authentication. No credentials are included in the example
environment, and no collection script retrieves or persists bank values.

Product Phase 2 credit notes, loyalty, affiliate adjustment and new-country refund
execution are excluded. Phase 1 Odoo receipt integration is required for production.
Exchanges, staff-created returns, partial pre-shipment cancellation and automated
carrier collection remain excluded source scope.

## Checkpoint

Storefront `dev`: `5beb4bbc86649c34448353eaeba00b328ab29943`.
Dashboard `dev`: `59f4f500be68c199ba7c2aef22547b19dbf6ca09`.
Both were clean at Phase 09 entry and include the Phase 08 commits. Phase 09 adds
documentation/artifacts only; it does not rerun or reinterpret broad Phase 08 QA.
See the validation report for canonical hashes and the final export manifest.
