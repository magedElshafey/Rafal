# EPIC-12 Sprint 01 requirements

US-110 adds live-country discovery, a country and covered-city picker, and confirmation when an existing shopper changes stores. An explicit store URL takes priority over the mock IP suggestion and main-store default. Confirmation saves the destination city and language. Cancel discards the draft. Necessary preferences are independent of tracking consent.

US-111 keeps Arabic and English available in each live store. The approved routes are `/sa-ar`, `/sa-en`, `/ae-ar` and `/ae-en`. Language switching keeps the store and destination. Legacy Saudi routes redirect permanently. Draft and paused stores fall back to the live main store with a localized notice. A distinct pause notice depends on the availability response carrying the provisional `store-paused` code.

The UAE storefront in this sprint covers discovery, location selection and Home. Backend integration remains necessary for transactional journeys, account preference sync, and complete country-specific content projection.
