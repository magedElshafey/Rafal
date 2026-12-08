# ADR-004: Affiliate Session Boundary

## Status

Accepted for Affiliate Panel Phase 05A.

## Problem

The Laravel backend exposes Affiliate authentication through `/api/v1/affiliate/*` with a bearer token that is intentionally rejected by Customer and Staff endpoints. The storefront needs Affiliate login and first-login onboarding without exposing this token to browser JavaScript or coupling it to the existing Customer session.

## Decision

The Affiliate Panel remains an independent route group inside the existing Next.js application. It uses a dedicated `rafal_affiliate_access_token` HttpOnly cookie and a server-only feature boundary.

- Server Actions mediate login, password change, terms acceptance, and logout.
- Server Components read `/affiliate/me` directly through `serverApi` for authorization and onboarding state.
- `next_step` is backend-authoritative and maps to Change Password, Terms, or the protected Dashboard.
- Authenticated Affiliate reads explicitly use `cache: "no-store"`; tokens and responses are never placed in shared or cross-user caches.
- A 401 invalidates only the Affiliate session. Customer and Staff cookies are never read, changed, or forwarded by this feature.
- Logout attempts backend token revocation, then always clears the local Affiliate cookie. The UI distinguishes confirmed logout from local-only cleanup.

## Why this application boundary

The existing app already owns localization, tokens, UI primitives, and server API transport. A route group supplies an independent shell and URL area without adding a second deployment or authentication platform. Session isolation comes from the dedicated cookie and API adapter, not from a separate Next.js process.

## Alternatives considered

### Browser token storage

Rejected. `localStorage` or a browser-readable cookie would expose the long-lived bearer token to client JavaScript and increase XSS impact.

### Reuse the Customer session

Rejected. The backend defines separate guards and credentials; interchange would violate the API contract and could create cross-account authorization bugs.

### Separate Next.js application

Rejected for this phase. It adds deployment, localization, and design-system duplication without a contract or product requirement.

## Consequences

- Affiliate forms require narrow Client Components, while identity checks and token-bearing requests remain server-only.
- Every protected page performs a fresh `/affiliate/me` authorization read. This favors correctness and isolation over speculative caching.
- The login page treats an invalid session as anonymous. The next successful sign-in replaces the stale Affiliate cookie. The page schedules no cookie writes, so a delayed page mount cannot clear a newer session in another tab.
- Dashboard, My Code, and Attributed Orders check `/me` before reading panel data. A 403 with a recognized onboarding step redirects there. A data-endpoint 401 opens Affiliate sign-in with an explicit recovery state, even if `/me` still accepts the cookie.
- Terms consent re-reads the current `page_id` after authorization and compares it with the page the affiliate viewed. Backend confirmation is required that the bodyless acceptance request binds consent atomically to the correct Terms version, because the Terms can change between the preflight and the write.
- After an uncertain payout POST, reconciliation only reads history. A successful GET without a new payout leaves the outcome unknown and submission locked for the active form. Route refreshes retain that in-memory lock while the form stays mounted. Cross-tab and reload-safe idempotency require backend support because each tab or full reload can start a new form instance.
