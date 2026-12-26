import Navbar from '../components/Navbar'
import { Link } from 'react-router-dom'

const policies = [
  ['Listings & prices','Farmers set the price per kilogram, stock, farm area, delivery terms and payment options for each crop. Mandi prices are reference rates. Checkout checks current prices and stock. A cart does not reserve produce.'],
  ['Distance & minimum weight','Buyers choose a search radius in Marketplace. Nearby results use the smaller of the search radius and the farmer’s limit. Location is optional for browsing. For a crop with delivery limits, share your approximate location at the delivery address. The app uses rounded coordinates and straight-line distance. It cannot verify the written address or road distance.'],
  ['How the minimum works','The farmer sets the minimum for the first 10 km and an increase for each additional 10 km or part of it. This applies per listing, including samples. You choose whether to increase quantity before checkout. No extra delivery charge is added. Crops without a limit keep their existing terms.'],
  ['Payment & checkout','Select a payment method accepted by every farmer in the cart. If the choices conflict, check out separately. Cash is due at delivery when COD is enabled. Online checkout is in test mode. Do not enter real payment details. Samples require COD, one crop and 1–10 whole kg.'],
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
