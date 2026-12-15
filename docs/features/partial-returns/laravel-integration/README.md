# Partial Returns · Laravel integration

Storefront owns the coordinated baseline for Storefront and Dashboard. Before editing either application, read these in order:

1. [Original Laravel guide](integration-guide-2026-12-14.pdf) — declared backend API, branch `feature/partial-returns`, 14 December 2026.
2. [Current integration status](integration-status.md) — authorized checkpoint, evidence and release gates.
3. [Approved implementation plan](implementation-plan.md) — increments, dependencies and acceptance criteria.
4. [Relevant contract gaps](contract-gap-analysis.md) — source observations, operation mapping, prior decisions and risk.
5. [Current backend answers](backend-clarifications.md) — questions, evidence and owner approvals.

The [requirements](../requirements.md), [RC.2 contract](../api-contract.md) and [Phase 09 handoff](../backend-handoff/README.md) document the historical local implementation. Preserve them when recording differences. Record backend answers in the clarification register and update the checkpoint when evidence or authorization changes. I0 is accepted. Storefront and Dashboard each have one implementation batch, followed by focused verification and QA handoff. Authorization applies to the whole named batch. Historical audit gates are interpreted using the current plan and clarification register.

Use the Laravel guide and actual API responses. The old Postman collection is historical; the updated collection is unavailable here. When an essential wire detail is missing, ask the project owner for one specific Postman request or response sample at a time.
