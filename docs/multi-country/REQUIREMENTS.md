# EPIC-12 current requirements — Sprints 01–04

Updated 2026-12-08 against User Stories v0.2 and the explicit phone OTP approval. This is the current scope; earlier sprint delivery gates do not override the enabled Sprint 03 commerce flows.

## Approved requirements

- US-110: live country and covered-city selection; explicit country URL wins; necessary country/city/language preferences persist independently of tracking consent. SA and AE are currently configured routes. Draft/paused countries are unavailable to shoppers. GeoIP suggestion and account preference synchronization still require backend contracts.
- US-111/114: Arabic and English per store, RTL/LTR at document level, language switch preserves country and destination; Arabic fallback for missing English text, no Arabic-art fallback for English banners. Shared product/category/review identity; published country CMS content. Shared blog admission is still missing for AE.
- US-112/157: country eligibility, backend price/tax/sale/stock projection; no exchange conversion or client price authority. Missing/unsupported/unavailable country offers cannot be purchased. Currency-aware formatting supports minor units, but future countries do not gain routes automatically. Historical order amounts stay immutable.
- US-153: one customer and verified phone across stores, one wishlist membership with country offers, separate country carts/addresses, order history country filter independent of shopping country. Global deletion must account for open orders in every country and analytics erasure once; its multi-country contract is outstanding.
- US-154: existing guest/authenticated checkout, country-owned address and delivery, backend-advertised payment methods, current authoritative quote and payment result. UAE cannot redeem Saudi loyalty; show the Saudi-only notice. No Mada fallback for UAE. Keep existing uncertain-outcome/duplicate-submit protections; backend owns exactly-once payment/order creation.
- US-113/155/156: backend/Dashboard own launch checks, assignments, content writes/copy/publication, pricing controls and lifecycle. Storefront consumes the resulting public projection and fails safely. Backend must enforce country ownership and permissions independently of UI.

## Authentication correction (explicit approval)

Preserve the approved phone OTP architecture, shared server-managed session, verification flows and verified read-only profile phone. The old email OTP instruction is superseded. New phone entry defaults to the selected live SA/AE calling code; normalize +966/+971 numbers to E.164 and retain explicit prefixes while editing or switching stores. Profile completion/update must compare the submitted phone to the verified identity. Email is optional profile/contact data, never a replacement login factor. Backend owns OTP delivery, throttling, global uniqueness and legacy-number migration.

## Design preservation

Commit 4043426 is the verified pre-EPIC-12 baseline. Existing production components, shell, Home composition, cards, typography, spacing, tokens and responsive behavior remain authoritative. Attached mockups communicate functional additions and are not redesign instructions. Country/city controls, phone calling code, order-country filters, localized unavailability and the UAE loyalty notice are narrow additions. NativeSelect remains the approved default. No new dependencies, component system, state library, authentication architecture or permanent API gateway.

## Current capability boundary

SA/AE catalogue, cart, purchase controls, wishlist, profile, addresses, checkout, history and public legal pages are enabled through existing components under the country flag. UAE contact/about/blog/offers/notifications, global settings/deletion and unsupported historical cancellation/return/reorder/review operations remain gated. Saudi loyalty/affiliate flows remain Saudi-only. Do not restore these links without reliable contracts and corresponding route admission.

## Acceptance boundary

[TRACEABILITY.md](TRACEABILITY.md) classifies all 76 numbered criteria across the ten stories. [BACKEND_HANDOFF.md](BACKEND_HANDOFF.md) specifies current consumers and proposed backend extensions. [MANUAL_QA.md](MANUAL_QA.md) carries the deferred Sprint 02/03/04 acceptance backlog. Automated fixture evidence is not live OTP/payment/Odoo/consent acceptance. Manual QA is deferred by explicit user instruction; engineering can finish without claiming release approval.
