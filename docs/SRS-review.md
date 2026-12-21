# Kissan Mitra requirements review

Reviewed against Experiment 1, the supplied Kisan Mitra SRS. The document is a useful scope statement. Four business rules need decisions before a release can be assessed against it. Location-based discovery is an additional requirement.

## Functional coverage

| ID | Current implementation | Remaining work |
| --- | --- | --- |
| FR-01 | Farmer registration, sign-in and profile. Profile edits work locally and are optional on the network. | Confirm whether farmer verification is mandatory before publishing. |
| FR-02 | Farmer listings include crop name, price, weight, description, optional photo URL and location. | Confirm whether a hosted upload or multiple photos are required. |
| FR-03 | Buyers can register, browse, filter, sort and compare stock and prices. | Listings without a saved area remain searchable by text. |
| FR-04 | COD and separate test integrations exist. | Live payment, reconciliation, refunds and real receipts remain unverified. Test receipts cannot establish a paid transaction. |
| FR-05 | Cart, checkout, stock deduction, split orders, status history, cancellation and return review. | Delivery status comes from the order workflow. No courier tracking integration has been established. |
| FR-06 | In-app order and return updates for farmers and buyers. | Latest 50 events, polling while visible, read status per browser. Decide whether offline push is required. |
| FR-07 | Admin can view orders, accounts and listings. | Transaction reconciliation, dispute decisions and refund audit history are incomplete. |
| FR-08 | Farmer dashboard shows 7, 30 and 90-day sales and demand, prior-period comparison by crop, and CSV export. | Ordered kilograms indicate demand on this farm only. Delivered order value does not prove payment collection. |

## Business decisions

- **BR-01** requires identity verification before listing. A farmer role currently permits listing. Define acceptable evidence, who approves it and how existing listings are handled.
- **BR-02** requires payment before confirmation. The existing COD flow confirms orders before collection. Decide whether to preserve COD as an explicit exception or require prepayment. Existing COD remains available pending that decision.
- **BR-03** requires admin approval before dispute refunds. A farmer can review returns. Receiving goods does not issue a refund. Specify who resolves disputes and records each refund. Keep simulator reversals separate.
- **BR-04** requires delivery partner updates within 24 hours. There is no dedicated delivery-partner role. Specify the initial handoff, event deadline, escalation and who can correct status.

## Non-functional acceptance gaps

| ID | Evidence still needed |
| --- | --- |
| NFR-01 | Define workload mix, latency and error thresholds. Run an authorized isolated 500-concurrent-user test. Current functional tests do not establish capacity. |
| NFR-02 | Verify HTTPS and transaction security end to end on the actual deployed checkout. Database TLS alone cannot establish this. |
| NFR-03 | Conduct usability sessions with farmers and buyers, including small screens, permission denial, keyboard access and slow connections. |
| NFR-04 | A development backup and isolated restore tool exists. Confirm a daily production schedule, retention, monitoring, and a timed recovery drill. |

## Nearby discovery acceptance

1. No location prompt on page load. The farmer chooses to attach an approximate area while at the farm. Removing it and saving removes the listing from nearby search. Existing unlocated listings stay in ordinary search.
2. Buyers choose a radius and explicitly request location. On denial, timeout or unsupported browsers, keep village and city search available. Never infer coordinates from names.
3. Round each coordinate to two decimal places before transmission. Store the farmer area only with that listing. Send buyer coordinates in a POST body and keep the search center in memory until cleared, reloaded or the session changes. Public results expose rounded distance. Distance queries can still reveal the approximate area.
4. Use straight-line distance between rounded areas, inclusive of the boundary, before pagination. Results may differ from travel distance and device accuracy can affect matches. Apply price, crop, location, stock and visibility filters together. Default to nearest first. Clearing location restores the ordinary catalogue.

## Document cleanup

Use the project name Kissan Mitra consistently. Remove template questions and library-system examples. Define measurable acceptance conditions and a priority for business rules. Reconcile the dispute and delivery-partner scope with the functional requirements before sign-off.
