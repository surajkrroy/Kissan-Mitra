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

## Confirmed backlog • Q60–80

These are requirements, not a release checklist marked complete.

| Decision | Acceptance rule |
| --- | --- |
| 60C | Farmer sets pickup minimum of at least 5 kg without distance escalation. |
| 61C, 62C | Farmer offers 1–10 kg samples free or paid, independent of the regular minimum. |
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
