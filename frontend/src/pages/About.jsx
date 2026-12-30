import Navbar from '../components/Navbar'
import { Link } from 'react-router-dom'

const policies = [
  ['Listings & prices','Farmers set the price per kilogram, stock, farm area, delivery terms and payment options for each crop. Mandi prices are reference rates. Checkout checks current prices and stock. A cart does not reserve produce.'],
  ['Wholesale offers','Sign in as a buyer to propose a price and quantity on eligible crops. Use Offers & chat to discuss the batch without sharing contact details. Buyer proposals wait up to 24 hours for a response. The farmer selects a validity period of 1 to 24 hours when accepting or countering. Accepting a proposal fixes the rate for that quantity but does not reserve stock. Start checkout before expiry for a 15-minute hold, even if the offer expires during checkout. A hold does not restart when you reopen checkout. Once it ends, review the listed price or send a new offer. Wholesale checkout is online only, in test mode.'],
  ['Mandi comparison','Farmers can choose a local reference market. Buyers can select another market without changing the order. Comparisons use the same crop, variety and grade. The modal wholesale rate is converted from rupees per quintal to rupees per kg. Check the arrival date. Missing grades, cached fallback reports and conflicting rates do not produce a price difference. Delivery and other costs are excluded.'],
  ['Distance & minimum weight','Nearby search uses straight-line distance inside your selected radius. Farms offering pickup can appear outside their delivery range. Location is optional for browsing. For delivery, use your location at the destination. Road estimates send rounded farm and destination coordinates to the configured routing service. The written address is not verified. Delivery with road limits needs a route within both the distance and travel time limits.'],
  ['How the minimum works','Road delivery uses farmer-set minimums through 10, 20, 30, 50 and 100 km and beyond. Legacy listings may use a straight-line minimum increasing every 10 km. You decide whether to increase quantity. Vehicle estimates use separate trips per listing and account for load space and payload. No delivery fee is added yet.'],
  ['Farm pickup','Select pickup for all eligible crops in your cart or place separate orders. The listing and pickup minimums apply without distance increases. Provide your contact details, collect from each farm and confirm receipt in order tracking after packing.'],
  ['Payment & checkout','Select a payment method accepted by every farmer in the cart. If the choices conflict, check out separately. Cash is due at delivery or pickup when COD is enabled. Online checkout is in test mode. Do not enter real payment details. Farmers can disable samples, offer them free or charge the retail price on delivery. Request one crop at a time, from 1 kg up to the farmer limit of at most 10 kg. Delivery range still applies. Prepayment-only stores block samples.'],
  ['Delivery & tracking','Orders are split by farm. The farmer accepts, packs, ships and marks the order delivered. Tracking details are supplied by the farmer. Check Order history for updates. Delivery times depend on the farm and carrier.'],
  ['48-hour settlement','The test system records online payment against each farm order. The 48-hour wait starts when the farmer marks it delivered. An open order complaint or pending or approved return pauses eligibility. Cancelled and returned orders are excluded. Eligibility does not move money. No admin or farmer receives real funds here.'],
  ['Cancellations, returns & refunds','Cancel while placed or accepted. After delivery, open tracking and request a return with a reason. The farmer may approve or reject it and confirm receipt. A return does not automatically issue a refund. Check the order for any test refund confirmation.'],
  ['Reviews & support','Buyers can review delivered regular non-test purchases. Reviews are public. Use Help to report a problem or open a complaint from an order for payment or delivery issues. Support can reply and look up order summaries through the buyer profile. Do not include passwords, OTPs or bank details.'],
  ['Privacy & account access','Use accurate listing and delivery details. Your order includes the delivery address and contact information for fulfilment. Nearby search uses a rounded area until cleared or reloaded. A checkout draft can remain in this tab during payment recovery. Sign out on shared devices.']
]
export default function About(){
  return <><Navbar/><main className="mx-auto max-w-5xl px-5 py-8 text-green-950">
    <header className="rounded-3xl bg-green-950 p-7 text-white sm:p-10">
      <h1 className="text-3xl font-bold sm:text-4xl">About Kissan Mitra</h1>
      <p className="mt-3 max-w-xl text-green-100">Buy directly from farms. Compare local crops, check delivery requirements and track each order.</p>
    </header>
    <h2 className="my-6 text-2xl font-bold">Marketplace terms</h2>
    <div className="grid gap-3">{policies.map(([title,body])=><details className="km-panel" key={title}>
      <summary className="cursor-pointer font-bold">{title}</summary>
      <p className="mt-3 max-w-prose leading-7 text-slate-700">{body}</p>
    </details>)}</div>
    <Link to="/marketplace" className="km-button mt-6">Browse crops</Link>
  </main></>
}
