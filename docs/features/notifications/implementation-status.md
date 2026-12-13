# RAFAL Notification Implementation Status

## Baseline

Branch `dev`, HEAD `4e226f4fd483e26dbb5aadda3edda88d79c6f4d9`. Clean initial index, tracked files and untracked inventory. Guide v1.1, 12 December 2026. Installed Node 24.19.0 selected through process-local PATH under the existing NVM installs directory. Dependencies and machine settings unchanged.

## Execution status

Phase 09 complete. Last verified implementation phase 07. Validation and patch handoff complete with the baseline failures and external release gates below. Next action is independent review of the unstaged patch.

| Phase | State | Evidence or gate |
|---|---|---|
| 00 Preflight | VERIFIED | Git baseline, package versions, guide, existing runtime and source inspected. |
| 01 Contract | VERIFIED | UUIDs, list/count, both preferences shapes, identity guards, no-content mutations and exact write contract tested. |
| 02 Center | VERIFIED | Server-rendered numbered pages, real populated/empty states, row layout and localized recovery. |
| 03 Reads | VERIFIED | A single PATCH or POST followed by one page and one count GET in the fixture. No idle timer or mutation retry. |
| 04 Destinations | VERIFIED | Known orders, explicit nested return ID, reference-only fallback, unknown types and missing wishlist mapping covered. |
| 05 Preferences | VERIFIED | Runtime snapshot gate, complete PUT, fresh baseline comparison, reconciled response, persisted reload and failure state covered. |
| 06 Privacy | VERIFIED | Server-derived customer, stale-view rejection, cross-tab signal without private data, late reply after logout, protected restore, locale and store isolation tested. |
| 07 UI | VERIFIED | Chromium widths 320/375/390/430/768/1024/1280/1440/1920, RTL/LTR, reduced motion, focus, switches, zoom and skeleton dimensions exercised. Physical devices and screen readers remain external checks. |
| 08 Automation | VERIFIED | Five Chromium scenarios passed together before the Back assertion was strengthened. Four passed on the subsequent run; the remaining Back-state failure was fixed and its targeted final run passed. Final TypeScript and touched-component lint passed. |
| 09 Review | VERIFIED | Feature-only tracked and untracked inventory reviewed. Complete unstaged patch supplied for independent review. |

## Changed files and architectural decisions

- **Transport and domain (01, 03–06).** `src/features/notifications/api/{notifications-api.server,parse-notifications,notification-destination}.ts` and `src/features/notifications/actions/notification-actions.ts`. Use the existing no-store server adapter and HttpOnly session. Parse untrusted input once; never forward backend URLs. GET a full current snapshot before PUT to guard against stale edits, and again after PUT to reconcile uncertain outcomes. The backend offers no atomic conditional write.
- **Center and shell (02–04, 06–07).** `src/app/[locale]/(storefront)/notifications/{page,loading}.tsx`, `src/features/notifications/components/{inbox-layout,notification-list,notification-bell,notification-lifecycle}.tsx` (lifecycle uses the `.ts` extension), `src/components/shell/storefront/header/HeaderActions.tsx`, and `src/features/auth/components/logout-form.tsx`. Existing Next error boundary retained. One authenticated bell reader and no polling. A private browser document restored from history re-enters the server guard. Ordinary mutations reconcile only the visible list and count.
- **Client context boundary (02, 07).** `src/app/[locale]/layout.tsx`, `src/components/providers/store-directory-provider.tsx`. A client wrapper renders the existing context provider. Accessing its nested Provider export from the Server Component produced an invalid element at runtime. Country data and query provider policy are preserved.
- **Settings (05).** `src/app/[locale]/(storefront)/account/settings/page.tsx`, `src/features/account/settings/components/account-preferences-section.tsx`. Removed the obsolete `actions/set-account-preferences.ts`, `server/{account-preferences-boundary,mock-account-preferences-store}.ts`, and `types/account-preferences.types.ts` under that settings feature. No production mock cookie read or write.
- **Copy (02–07).** `src/messages/{ar,en}/{account,common}.json`.
- **Validation (08).** `tests/notifications.test.mjs`, `tests/e2e/{notifications.spec.ts,notification-fixtures.mjs,server.mjs}`, `playwright.config.ts`. New fixture mode is scoped to the notification suite. The health check uses a static local asset so an unrelated checkout fixture cannot prevent the suite from starting.
- **Recovery (00–09).** This file.

## API contract uncertainties

- The two decoded preference representations are compatibility hypotheses. All four booleans must be present; contradictory direct/nested values fail closed.
- Country is sent by the existing adapter. Backend cross-country scope, including read-all, needs independent release verification.
- Wishlist product IDs have no verified canonical slug mapping. The row stays readable without a product link. Returns with a public reference alone open the order; a valid nested return ID enables focus.
- Browser push deferred. No Firebase, device registration, permission, OTP payload or backend logout payload change.

## Validation evidence and known failures

- `npx --no-install tsc --noEmit --incremental false` passed (0). An earlier run overlapped regeneration of Next types and was repeated independently.
- `npm run build` passed (0), 95 static pages, with loopback API/site origins and telemetry off.
- `node --test tests/notifications.test.mjs tests/storefront-localization.test.mjs tests/cart-navigation-link.test.mjs` passed (0), 15/15 including eight notification tests.
- `node --test tests/notifications.test.mjs tests/partial-returns-tracking.test.mjs tests/country-feature-completion.test.mjs tests/auth-phone.test.mjs` exited 1, 56/58. O1 currency fixture and C6 country-header assertion failed identically in an isolated archive of the original commit (14/16 partial-return tests).
- `npm run lint` exited 1. Original commit independently reproduces the error at `tests/guest-cart-session.test.mjs:16`. Two unrelated warnings in the partial-returns handoff validator. Changed source/test file lint passed (0).
- `npx --no-install playwright test tests/e2e/notifications.spec.ts` uses synthetic data, a loopback server and installed Chromium. In-progress failures included checkout readiness, cold route compilation, a delivery-city modal, a pre-stylesheet skeleton measurement, and restoration of a stale private document. Recorded fixes include session restoration/reconciliation and de-duplicated local/cross-tab invalidation. Windows test process cleanup required execution permission for the fixture process tree.
- Successful Chromium evidence is under `test-results/notifications-guest-isolat-17ee8-ative-reads-and-preferences/` (desktop and mobile Arabic screenshots, request-budget JSON). Production latency, bundle delta and screen-reader conformance unmeasured.

## Final handoff

App Router history replay could show an earlier unread row after a confirmed mutation. A restored private view now reconciles with the server. The final Back assertion verified that only one row remained unread. Targeted Chromium rerun passed (1/1, exit 0). Production build and the other four browser scenarios preceded this last repair. Final typecheck and ESLint on the two changed components passed.

Final measured notification requests: guest 0; authenticated center 1 list + 1 count; five fresh focus events 0; single/bulk read each 1 write + 1 list + 1 count; page two 1 list; browser Back 1 list; settings open 1 GET; save 1 guard GET + 1 PUT + 1 reconciliation GET.

## Recovery instructions

Review the full patch and the external gates above. On resume, compare git status and the current diff against the baseline and this inventory before editing. No staged changes, commits, pushes or deployments.

## Independent review follow-up — 13 December 2026

Ready for independent review. The four requested fixes are in the working tree.
- Preferences now retain only local edits when a reload or pre-write conflict supplies a newer baseline. Older reload responses are discarded. A translated conflict message prompts an explicit retry with all four booleans. The guard GET and PUT remain separate backend operations.
- A read mutation retains visibility-triggered refresh requests until it settles. A successful authorized page read reveals concealed content. Restoring a persisted private settings or inbox document re-enters its server session guard.
- Bulk availability observes the existing bell count through the scoped query cache. Unknown totals leave the action available. The mutation lock prevents overlapping writes.
- Settings uses the same card and row layout for the four-row loading placeholder and the interactive preferences form, including the heading, dividers, switches and save footprint.

Focused Node tests passed 8/8 and Chromium passed 8/8 (exit 0 each). Chromium verified the explicit merged PUT, one delayed PATCH and one page reconciliation across visibility restoration, and re-enabling bulk for an off-page arrival. The first browser run exited 1 on history restoration and an interceptor that survived its test. Both cases passed on the final full run. Routine single and bulk each recorded one write, one page GET and one count GET.

Changed-file ESLint, standalone TypeScript, loopback production build (95 pages), and git diff --check passed (exit 0 each). One intermediate standalone typecheck exited 1 on generated Next validators while the browser fixture was running. The final standalone check ran after the production build. The prior baseline lint and partial-return failures above were outside this review.

Manual release verification remains open for real Laravel preference envelopes, scope across countries, and simultaneous writes without backend conditional updates. Verify the skeleton and loaded form on a narrow Arabic RTL screen and test account switching while a read is in flight. Wishlist slug mapping and reference-only return navigation retain the limitations recorded above.

### Complete patch inventory

Relative to the baseline commit. A denotes new working-tree files, M modified files, and D deleted files.

```text
A	docs/features/notifications/implementation-status.md
M	playwright.config.ts
M	src/app/[locale]/(storefront)/account/settings/page.tsx
M	src/app/[locale]/(storefront)/notifications/loading.tsx
M	src/app/[locale]/(storefront)/notifications/page.tsx
M	src/app/[locale]/layout.tsx
M	src/components/providers/store-directory-provider.tsx
M	src/components/shell/storefront/header/HeaderActions.tsx
D	src/features/account/settings/actions/set-account-preferences.ts
M	src/features/account/settings/components/account-preferences-section.tsx
A	src/features/account/settings/components/preferences-layout.tsx
D	src/features/account/settings/server/account-preferences-boundary.ts
D	src/features/account/settings/server/mock-account-preferences-store.ts
D	src/features/account/settings/types/account-preferences.types.ts
M	src/features/auth/components/logout-form.tsx
A	src/features/notifications/actions/notification-actions.ts
A	src/features/notifications/api/notification-destination.ts
M	src/features/notifications/api/notifications-api.server.ts
M	src/features/notifications/api/parse-notifications.ts
A	src/features/notifications/components/inbox-layout.tsx
A	src/features/notifications/components/notification-bell.tsx
A	src/features/notifications/components/notification-lifecycle.ts
A	src/features/notifications/components/notification-list.tsx
M	src/messages/ar/account.json
M	src/messages/ar/common.json
M	src/messages/en/account.json
M	src/messages/en/common.json
A	tests/e2e/notification-fixtures.mjs
A	tests/e2e/notifications.spec.ts
M	tests/e2e/server.mjs
M	tests/notifications.test.mjs
```
