# Phase 10.34 · Staging integration checkpoint

Application release tested: 4796cdf on [Render staging](https://kissan-mitra-staging.onrender.com).
Scope: staging, not production approval.

## Release checks for 4796cdf

- 66 backend tests and 6 frontend tests passed with no skips. Lint and the staging build passed.
- The staging smoke check verified database health, the React shell on 12 routes, the settlement report bundle markers, catalogue and product reviews, nine guest access denials (401) and JSON 404 handling.
- On the isolated MongoDB replica, a ₹100 simulated payment moved from held to disputed and back after a complaint reply. Aging that test delivery to 49 hours moved it to eligible. A return request and farmer approval blocked eligibility again. Completion excluded the amount in both order views and the admin totals. The admin could not approve the return and a duplicate completion returned 409.
- The signed-in staging admin report showed COD separately from Razorpay test and displayed five settlement categories at 390 px. No online funds moved.

## Earlier checks on 95b494b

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
| GET /orders/support/queue, PATCH /orders/support/:id | Admin. Use group=complaints for complaints and reports or group=help for help tickets. Filter by closed=1 for resolved requests. Send reply to close once. |
| GET /admin/accounts/:id/orders | Admin. Buyer-specific order summaries, paginated, excluding address, tracking and payment identifiers. |
| GET /admin/workload | Admin. Open support counts and pending farmer reviews. |
| GET /admin/payments | Admin. Method totals and test settlement buckets. Values are in paise. COD has no settlement buckets. |
| GET /admin/activity | Admin. Paginated ticket closures and recorded verification decisions with shortened identifiers. |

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
