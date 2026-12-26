# Phase 10.34 · Staging integration checkpoint

Application release tested: 95b494b on [Render staging](https://kissan-mitra-staging.onrender.com).
Scope: staging, not production approval.

## Verification record

- Public staging: connected database, React shell for 12 routes, latest navigation markers, listing and review API, protected routes returning 401 to guests, JSON 404. The Mandi feed returned 20 rows with stale=false during this check. This does not guarantee today's prices for every market.
- Chrome at 390 × 844: location skip, marketplace with six listings, crop details and About opened without document-level horizontal overflow. No location permission was granted.
- Disposable local MongoDB replica: the role integration test exercises farm radius, buyer search radius, minimum kg, COD exclusion, simulated online order, dispatch, tracking, delivery, complaint ownership, scoped support lookup, reply and return hold. Test accounts and test orders stay outside Atlas.
- Frontend: five tests, lint and staging build passed.

## API reference for the new flows

All paths below are relative to /api/v1 and require a signed-in session, except public discovery.

| Request | Access and behavior |
|---|---|
| POST /products, PATCH /products/:id | Farmer. paymentMode is cod, online or both. Optional delivery contains integer rangeKm, minimumKg, stepKg. Attach farmArea when using delivery limits. |
| POST /products/nearby | Public. Send center with numeric lat and lng plus radiusKm (1–200). Results obey both radii before pagination. |
| POST /orders/quote | Buyer. Send ids (1–30 distinct crop IDs) and center for limited listings. Check issue, stock, minimumKg and payment for each row. |
| POST /orders | Buyer. Include the same center for limited crops and reuse the same attemptId and payload on retries. Stock and delivery limits are checked again during purchase. |
| GET /orders/mine | Buyer or farmer. Test settlement may be pending, held, disputed, excluded or eligible. Eligibility is calculated on read. |
| POST /orders/support, GET /orders/support | Buyer or farmer. Submit kind (Complaint, Help or Report), message (1–600 characters), optional owned orderId. Read own requests. |
| GET /orders/support/queue, PATCH /orders/support/:id | Admin. Filter by closed=1 for resolved requests. Send reply to close once. |
| GET /admin/accounts/:id/orders | Admin. Buyer-specific order summaries, paginated, excluding address, tracking and payment identifiers. |

## Reproduction and open checks

Run from the repository root with Node 24, installed dependencies and MONGOD_BIN pointing to a local mongod executable. Without MONGOD_BIN the replica integration suite is skipped.

~~~sh
npm --prefix backend test
npm --prefix backend run staging:check -- https://kissan-mitra-staging.onrender.com
cd frontend
node --test
npm run lint
VITE_KM_STAGE=staging npm run build
~~~

Before final sign-off, verify authenticated staging screens with designated test accounts, including mobile checkout, farmer shipment edits, buyer return and support replies. A successful SPA shell response alone does not validate signed-in pages. Confirm staging user-update privileges for tickets. Location is an estimate supplied by the client, not verified street or driving distance. The 48-hour timer starts at the farmer's delivered event. No real custody, farmer transfer or automatic payment refund is implemented.
