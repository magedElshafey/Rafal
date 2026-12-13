# EPIC-12 current requirements — Sprints 01–04

> **Approved 2026-12-12 source-of-truth change:** `references/MULTI_COUNTRY_INTEGRATION_GUIDE.pdf` v1.0 governs both implemented API contracts and business behavior. Its Section 8 differences are approved backend behavior, not pending decisions. The historical requirements below describe the earlier proposal and must not drive active implementation where they conflict with the guide. In particular: `X-Country`, active/default lifecycle, one cart per customer/token, shared addresses, currency objects, per-country loyalty and affiliate wallets, manual country price rows, country-scoped categories/blog, shared About/contact details, and all-country legal page fallback are approved.

Updated 2026-12-08 against User Stories v0.2 and the explicit phone OTP approval. This is the current scope; earlier sprint delivery gates do not override the enabled Sprint 03 commerce flows.

## Approved requirements

- US-110: live country and covered-city selection; explicit country URL wins; necessary country/city/language preferences persist independently of tracking consent. SA and AE are currently configured routes. Draft/paused countries are unavailable to shoppers. GeoIP suggestion and account preference synchronization still require backend contracts.
- US-111/114: Arabic and English per store, RTL/LTR at document level, language switch preserves country and destination; Arabic fallback for missing English text, no Arabic-art fallback for English banners. Shared product/category/review identity; published country CMS content. Shared Blog admission now covers SA/AE (US-156 AC-04), with backend publication integration outstanding.
- US-112/157: country eligibility, backend price/tax/sale/stock projection; no exchange conversion or client price authority. Missing/unsupported/unavailable country offers cannot be purchased. Currency-aware formatting supports minor units, but future countries do not gain routes automatically. Historical order amounts stay immutable.
- US-153: one customer and verified phone across stores, one wishlist membership with country offers, separate country carts/addresses, order history country filter independent of shopping country. Global deletion must account for open orders in every country and analytics erasure once; its multi-country contract is outstanding.
- US-154: existing guest/authenticated checkout, country-owned address and delivery, backend-advertised payment methods, current authoritative quote and payment result. UAE cannot redeem Saudi loyalty; show the Saudi-only notice. No Mada fallback for UAE. Keep existing uncertain-outcome/duplicate-submit protections; backend owns exactly-once payment/order creation.
- US-113/155/156: backend/Dashboard own launch checks, assignments, content writes/copy/publication, pricing controls and lifecycle. Storefront consumes the resulting public projection and fails safely. Backend must enforce country ownership and permissions independently of UI.

## Authentication correction (explicit approval)

Preserve the approved phone OTP architecture, shared server-managed session, verification flows and verified read-only profile phone. The old email OTP instruction is superseded. New phone entry defaults to the selected live SA/AE calling code; normalize +966/+971 numbers to E.164 and retain explicit prefixes while editing or switching stores. Profile completion/update must compare the submitted phone to the verified identity. Email is optional profile/contact data, never a replacement login factor. Backend owns OTP delivery, throttling, global uniqueness and legacy-number migration.

## Design preservation

Commit 4043426 is the verified pre-EPIC-12 baseline. Existing production components, shell, Home composition, cards, typography, spacing, tokens and responsive behavior remain authoritative. Attached mockups communicate functional additions and are not redesign instructions. Country/city controls, phone calling code, order-country filters, localized unavailability and the UAE loyalty notice are narrow additions. NativeSelect remains the approved default. No new dependencies, component system, state library, authentication architecture or permanent API gateway.

## Current capability boundary

SA/AE catalogue, cart, purchase controls, wishlist, profile, addresses, checkout, history and public legal pages remain enabled. Final completion pass also admits shared Blog, country About Us/Contact/Offers, shared settings shell and the supported notification inbox states. Order cancellation, returns and review entry use existing capabilities and require the historical order country to match the active store. UAE maps use the same picker and backend city/coverage architecture. Saudi loyalty and affiliate stay Saudi-only; account deletion remains protected. Reorder, populated notification actions, preference persistence and tracking-consent UI are not implemented by removing a gate. See the final completion matrix in TRACEABILITY for exact remaining frontend work and dependencies.

## Acceptance boundary

[TRACEABILITY.md](TRACEABILITY.md) classifies all 76 numbered criteria across the ten stories. [BACKEND_HANDOFF.md](BACKEND_HANDOFF.md) specifies current consumers and proposed backend extensions. [MANUAL_QA.md](MANUAL_QA.md) carries the deferred Sprint 02/03/04 acceptance backlog. Automated fixture evidence is not live OTP/payment/Odoo/consent acceptance. Manual QA is deferred by explicit user instruction; engineering can finish without claiming release approval.

## Final feature ownership

About/static pages and contact details belong to the country (US-156, Appendix B / US-097, BR-15); Contact international entry follows Appendix C / US-096. Offers and public coupons are country-scoped (US-156 AC-05). Settings identity is shared (BR-08); notification language follows BR-09. Order actions use existing contracts with explicitly proposed country enforcement; frontend never calculates refunds or reconstructs historical prices. Tracking consent requires the US-127 base lifecycle/copy/contract; v0.2 supplies its cross-country invariants, not a replacement UI. See TRACEABILITY for absent frontend work and exact dependencies.
