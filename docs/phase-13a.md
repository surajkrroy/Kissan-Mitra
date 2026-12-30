# Kissan Mitra • Phase 13A decisions

## First increment • Q56–59

Farmer rates in INR per 1 kg, 5 kg or quintal convert to per-kg prices. Round each line total to paise. Existing listings keep their old price until the farmer configures both rates. Existing orders keep their saved prices.

| Decision | Rule |
| --- | --- |
| 56D | Keep the selected price unit and both rates on the listing. |
| 57A | Wholesale starts at 100 kg for grains, 25 for spices, 50 for vegetables, fruits, pulses and other. Farmers may raise the threshold in 5 kg steps. |
| 58B | Combine matching farmer, crop, variety and grade. Use the category and normalized crop name to identify a crop for pricing. Keep each batch's own rate. |
| 59B | Retail steps of 1 kg, wholesale steps of 5 kg on grouped weight. Wholesale requires online payment. |

For configured listings use a 5 kg minimum and 5,000 kg maximum, subject to narrower farmer limits. Count all configured grades and varieties of the same named crop from one farmer toward the cap. Apply the strictest matching batch limits. Conflicting thresholds require separate orders. Vehicle capacity and density constraints are a separate increment.

## Confirmed decisions • Q60–80

See implementation notes below for partial coverage.

| Decision | Acceptance rule |
| --- | --- |
| 60C | Farmer sets pickup minimum of at least 5 kg without distance escalation. |
| 63A | Configurable road distance bands through 10, 20, 30, 50, 100 km and beyond use minimums of 5, 10, 15, 20, 30 and 30 kg respectively. |
| 64D, 65C | Farmer sets 10–30% advance. Balance due within 24 hours of ready status before dispatch. |
| 66C, 67B | Reschedule or substitute with consent, otherwise refund in full. Honour a started 15-minute checkout hold when negotiations expire. |
| 68C, 69C | Fare includes base, road distance, vehicle, trips and loading. Buyer transport permits retail cash or online, wholesale online only. |
| 70B, 71C, 72C | Each trip has its own OTP and proof. Confirm the whole order after all trips. Start returns separately per delivered batch. Pickup requires OTP, handover photo and buyer confirmation. |
| 73A | Return maximums from delivery are 12 hours for vegetables, 24 hours for fruit, 7 days for grains, pulses and spices, 3 days for other. Keep complaints separate. |
| 74C, 75B | Hold only disputed quantity and related charges. Release eligible remainder within 24 hours after return expiry and issue clearance. Record mutual agreement and digital confirmation for cash refunds. |
| 76C | Contact buyer and assess rescheduling, freshness and failure reason before charges or refunds. |
| 77C, 78B, 79C | Automatic validation with flagged cases to admin. Free browsing. Verify sellers and delivery partners. Mobile OTP to order, optional business details, extra high-value checks. |
| 80B | Keep configurable rules within Overview, Complaints, User Support, Verification, Payment & Refund Reports and Activity History. |

## Sample increment • Q49, Q61C, Q62C

Farmers can disable samples or offer free or retail-price samples. The farmer sets the maximum per request between 1 and 10 whole kg. New farmer forms default to off. Existing crops without a policy retain paid samples up to 10 kg. The regular weight minimum does not apply, but stock and service radius still apply. Paid requests use the existing COD flow. Online-only crops block paid requests. Store-wide prepayment blocks all samples pending integration with online sample checkout.

## V3 implementation audit • Q1–56

These groups overlap in the source roadmap. A decision in the index records intent, not test coverage.

| Scope | Code evidence | Remaining V3 work |
| --- | --- | --- |
| Q1–6, Q47, Q51–55 | App routes include public discovery, order history and a buyer dashboard redirect. User roles include buyer, farmer and admin. | Pilot goals require measurement. Partner role, contact rules, fee settings and PWA readiness need work or verification. |
| Q4–15, Q56 | Catalogue trade rules convert unit prices, group configured listings and enforce limits in checkout. | Legacy listing migration, comparable mandi matching, negotiation and transport capacity. |
| Q15–24 | Nearby search and delivery quotes use geographic distance. | Vehicle dimensions, payload, density, packaging, road route and duration, configurable bands, pickup and cost shares. |
| Q25–31, Q50–51 | Farmer shipment tracking exists. | Partner verification and allocation, trip proof, reminders, automatic confirmation, fallback and partner payment rules. |
| Q32–35, Q43–48 | Test checkout, cancellation and stock restoration exist. Delivery settlement uses a fixed 48-hour test calculation. | Fulfilment-specific payment, packing costs, advance booking, return-aware release and complaint holds. |
| Q36–42, Q46 | Order return states and support exist. | Crop windows, evidence, escalation deadlines, proportional refunds and partial holds. |
| Q49 | See sample increment. | Online payment compatibility remains open. |

Code review scope is the repository. Staging deployment and real payments are not certified here.

## Logistics increment • Q16–18, Q22–24, Q60, Q63

- Pickup is opt-in per listing. The farmer sets a 5–5,000 kg pickup minimum. Ordinary trade and inventory constraints still apply. A cart uses a single receipt method. Pickup skips routing and takes contact details only. Orders split by farmer. The buyer confirms collection after packing. No courier shipment is created. Q72 handover OTP and photo remain pending.
- Road mode uses six non-decreasing farmer minimums, maximum radius, one-way duration and per-listing trip budget. Regular distance minimums do not apply to samples. The order server rechecks the load and the farm coordinates. It ignores client route estimates. No route means no road checkout. Existing straight-line policies remain supported.
- For road mode set KM_OSRM_URL on the backend to a trusted OSRM-compatible HTTPS base URL with driving coverage. Local development also permits loopback HTTP. Configure the base before publishing road-only listings. Only rounded endpoint coordinates are used for routing. No public fallback is enabled. Check route coverage on staging before use. The local integration test uses a controlled HTTP fixture.
- Loose load is limited by usable volume times bulk density and payload. Packed load assumes whole boxes, fixed orientation, usable stacking height and full tare, including a partial last box. Trips are estimated independently per listing. Snapshot values include road km, minutes, kg per trip and trip count or pickup location.
- Pending work includes preset vehicles, actual carrier confirmation, combined loads, multi-vehicle scheduling, freshness checks between trips, fees and farmer contributions. Existing payment policies remain in place pending fulfilment-specific migration.

## Registered delivery partner • Q25, Q28, manual part of Q29

Register with the partner role, mobile and locality. Use the existing Twilio Verify configuration for SMS. Without a configured provider the account can sign in, but cannot submit an application or receive jobs. Challenges and one-use application grants are bound to the signed-in partner. Profile changes are locked while pending and approved.

Partner reviews are in the existing admin Verification section. Inspect original identity and vehicle papers in person and confirm payload before approving. No identity document numbers or images are collected. A rejection reason is visible to the applicant. Approval and rejection are recorded in Activity History. The application does not verify documents with a government registry.

An approved partner shares their code with farmers. From a packed non-pickup order the farmer invites one partner for the entire order. The estimated per-trip crop weight must fit the declared payload. The partner confirms actual loading feasibility including packaging. Before acceptance only crop, pickup locality, route estimate and load details are shown. After acceptance, the active job includes the destination. The farmer may withdraw before dispatch. Dispatch creates a tracking reference, and delivery removes the job from the partner feed. The partner cannot list other orders or mark delivery complete.

Remaining work includes automated matching, partner fees and contributions before checkout, availability and trip scheduling, proof and buyer delivery confirmation. Current dispatch uses the existing farmer completion flow. Test fixtures emulate the SMS provider and never send messages.

## Phase 11–12 • buyer address book

Profile manages up to ten labelled addresses per buyer. Writes follow the existing profile editing flag and database grants. Address records are excluded from account responses and fetched from the buyer-only endpoint with no-store. Changes use a book revision check. Checkout copies only the selected contact and address fields and clears the previous area so distance-limited orders need a fresh destination. Pickup does not show the address selector. Changes do not rewrite earlier orders.

Staging health includes a short revision when the host supplies a valid RENDER_GIT_COMMIT. Compare it against the intended deployment before reporting the release live.

## Phase 11–12 • personal and business buying

A buyer can stay with household buying or choose wholesaler, shop, restaurant, supermarket, processor or institution at registration or later in Profile. Selecting Household and saving removes the business details after confirmation. Orders, permissions and pricing rules are unchanged. No second account or buyer dashboard is created.

The buyer-only GET and PUT /api/v1/auth/business use a separate revision and omit business details from the general account response. Updates follow the existing profile editing switch. Account language is a browser preference for login, registration, personal details, business profile and the address book. Shared site navigation, verification panels and API errors can still appear in English. Buyer mobile OTP and additional high-value checks remain separate work.

## Phase 13A • feasible quantities at checkout

- For configured crops, use the strictest farmer cap across batches, varieties and grades of that farmer's normalized crop name. Keep the 5,000 kg ceiling. Only matching variety, category and grade contribute to the wholesale threshold. Older single-price listings remain on their original policy pending migration.
- The first and last selectable weights account for existing cart quantities, stock, transport, and applicable 5 kg wholesale steps. The per-batch delivery minimum stays separate from the grouped pricing minimum. A COD-only batch keeps its pricing group below wholesale weight.
- Product details let the buyer choose farm pickup before adding a crop. Cart and checkout can propose a replacement quantity for one batch at a time. Every accepted change requests a new quote. An unavailable route, incompatible thresholds or an empty feasible range must not produce a correction. Order creation revalidates stock, rates, route and truck space.
- The farmer sees estimated capacity and quantity ranges by road band. Distinct listings still use separate trips. These estimates use farmer-supplied data. They do not reserve vehicles or calculate delivery charges. Road tests use a local fixture. A configured routing service is still required on staging.

## Phase 13B • mandi comparison

Farmers using tiered pricing can choose a reference market while editing a crop. The optional trade.mandi stores only the state, district and market. Buyers may switch markets on the product page. A change affects the comparison for this visit only. No report changes the actual checkout price.

Comparison requires a matching commodity name, variety, grade and market identity. Matching ignores case and whitespace. The latest matching arrival in a complete filtered response supplies the modal wholesale rate per quintal. Divide by 100 for the per-kg comparison against the selected tier. The product page shows the arrival date. A feed outage with cached fallback, missing identifiers, incomplete results, future dates or conflicting latest rates produces no price difference. Listings without variety and grade can still browse reports. The mandi board accepts report filters in the URL and offers both units.

The current feed has no market coordinates. Farmers choose their nearest relevant mandi manually. Automatic distance ranking needs verified market coordinates. No farmer coordinates are sent to the report service. See the next section for negotiation and stock holds. Advance booking remains separate.

## Phase 13B • private offers and checkout holds (Q51, Q67B)

A signed-in buyer opens a discussion on one active online-capable batch with wholesale terms. Buyer proposals allow 24 hours for a response. The farmer selects 1–24 hours when accepting or countering. Both parties can chat until agreement, decline or expiry. A revision check prevents accepting an outdated proposal. A buyer accepting the farmer's counteroffer keeps its original deadline. The basic contact filter rejects common phone numbers, links and email addresses. It cannot detect all disguised contact information.

Only the participants can read a thread. The inbox refreshes every 10 seconds. Separate offer records use the wholesale:productId:objectId key space in testreceipts, alongside checkout records, with no additional Atlas privileges. Before scaling, add dedicated participant indexes and decide retention for closed discussions.

A buyer may start a 15-minute checkout before agreement expiry. A retry returns the original deadline. The transaction writes the product version to serialize competing holds and stock changes. Public stock and order validation subtract other unexpired holds. The farmer's own listing shows physical stock and editing is blocked during a hold. Time expiry removes the hold from available-stock calculations without incrementing stock. The offer itself becomes unusable. The original offer deadline never shortens a started hold.

The separate checkout binds buyer, farmer, listing, crop, variety, grade, kg, integer paise per kg and one payment attempt. The order and hold consumption commit together. Existing delivery and payment eligibility rules still apply. Payment is test only. A closed or expired payment attempt must not be reused. Late test captures after expiry require review. No live refunds or settlements are enabled here.
