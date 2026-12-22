# Kissan Mitra

Kissan Mitra connects farmers and buyers through a React marketplace and an Express API backed by MongoDB. The web app supports cash on delivery.

## Current features

- Farmers can list crops, edit stock, hide listings, fulfil orders and cancel eligible orders.
- Buyers can search by crop or location, filter by category, manage a browser-local cart and track deliveries.
- Checkout creates one order per farmer in a single transaction. A stock shortage or a changed price cancels the transaction.
- The order lifecycle runs from placed to accepted, packed, shipped and delivered. Placed and accepted orders can be cancelled. Cancellation by the buyer, farmer or admin restores stock once. After delivery the buyer can request a full order return with a reason. The farmer or admin may approve or decline, then acknowledge receipt. Mixed legacy orders need admin review. Returned produce is not automatically restocked or refunded.
- Existing admins land on `/admin/dashboard` after login. Public registration supports buyer and farmer accounts.

## Customer reviews

A buyer can open My Orders → View & review after delivery. Select one to five stars per crop and optionally add up to 500 characters. Each crop in a delivered order can have one review. Samples and simulated or gateway-test transactions are excluded. Returns remain independent of feedback.

The product page shows the average across visible reviews and six reviews per page. Only the rating, comment and submission time are public. Never include contact or delivery details in a public comment. Buyers may remove their published feedback, then rate again. Admins can hide a review in Dashboard → Orders. A hidden review stays off the public page and cannot be reposted on that item. Reviews are stored on existing order items and use existing order permissions. No new collection or Atlas role is needed.

## Prepayment policy (BR-02)

COD remains the default. To test requiring payment with UPI Lab running locally, launch from the repository root with `npm --prefix backend run both -- --upi-lab --require-prepayment`. Add `--verify-farmers` to test the approval gate at the same time. The local switches affect port 5000 only.

For a separate development server configured for Razorpay Test Mode, set `KM_REQUIRE_PREPAYMENT=1` in that server's environment. New COD orders, COD-only samples and client-selected simulator approvals are blocked. If neither provider is available, checkout is blocked. Completed purchases can still be recovered with their original idempotency keys. Both providers are test-only. Leave this flag off in the Render staging Blueprint to exercise the COD flow. Production prepayment needs a live integration, reconciliation and refund handling.

## Mobile and location preferences

On the first home, login, registration, marketplace or buyer dashboard visit in a tab, choose a delivery mobile number and an optional distance range. Skip and Escape discard the draft. Reopen **Mobile & location** on Home. Location is requested only after a click. The marketplace receives coordinates rounded to two decimals for nearby searches. A page reload clears the active area and phone preference. Checkout still keeps its normal draft in the tab for retries.

SMS is disabled by default. Without a provider the number only prefills checkout. To opt into Twilio Verify on a dedicated test service, set server secrets `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID` and `KM_SMS_PROVIDER=twilio`. SMS can incur charges. Restrict provider destinations and set spending controls before enabling. Use only authorised test recipients. Never paste credentials or codes into project files or chat.

The single-process service limits sends to 20 per hour globally and three per hour per mobile, with a one-minute cooldown and five checks per challenge. Restarts clear these limits and invalidate tokens. Use shared rate limits and storage before scaling. Codes go directly to the provider for checking. A successful check lets the server mark a matching delivery mobile as verified for orders placed in the next 30 minutes. This does not sign anyone in, change the profile, or approve a farmer.

## Delivery tracking

In Orders, farmers or admins can enter a partner name and tracking ID when shipping a packed order. Leave both blank for direct delivery. Details can be corrected while shipped. Buyers see the tracking ID under Order tracking and receive an in-app notification after corrections. Supported carrier names link to their official tracking pages where buyers can paste the ID. Other couriers are shown as text. Shipment progress comes from manual order updates.

## Razorpay Test Mode on the network site and staging

Use a project test account configured for automatic capture. Add RAZORPAY_TEST_KEY_ID (rzp_test_ prefix) and RAZORPAY_TEST_KEY_SECRET to the private backend/.env for network development. On Render Free, use the staging service environment settings for the two test keys and redeploy. Keep KM_REQUIRE_PREPAYMENT off for COD. Without both keys, Razorpay stays disabled. Never commit or share credentials. Restart with `npm run both -- --upi-lab` in backend. On port 5001 open a new buyer checkout and choose **Online payment · Razorpay Test Mode**. Use dummy details and test instruments only. The local site retains its separate UPI Lab. Existing COD orders stay COD.

The backend calculates INR paise from current product prices, binds one gateway order to a buyer checkout, verifies signed callbacks and checks capture with Razorpay. Only verified test payments create Razorpay test orders and deduct stock. After a lost callback use **Retry same checkout** in the original tab to check the saved gateway order. **Check status** reads the app receipt only. If gateway order creation fails ambiguously before the checkout opens, close the attempt and start again.

Test mode does not move real money. There is no inventory reservation, webhook reconciliation or automatic Razorpay refund. If a payment succeeds but inventory changes or a checkout closes, review the unmatched test payment in the test dashboard. Do not enable live payments with this workflow.

## Admin dashboard

The overview shows open orders, active in-stock listings, registered farmers and registered buyers. Refresh the dashboard to pull changes made in other sessions.

- **Orders** supports search by order ID, buyer or crop, open and closed filters, tracking and status updates. Only admins can change the status of legacy mixed orders.
- **Listings** supports crop or location search, status filters and confirmed hide or restore actions. These use the existing listing visibility setting. A farmer can still change visibility for their own listing.
- **Accounts** is a read-only directory with name and role filters. It omits contact details and passwords. Listings and accounts return 12 records per page.

The API checks the current database role for every admin request. Admin accounts must be provisioned separately by the project owner. There is no default admin password.

### First admin setup

The database owner can run `npm run admin -- --check` from the backend folder to see the database name and admin counts. This uses the backend MongoDB configuration. To set up the first admin, run `npm run admin` in a private interactive terminal. Verify the target database, use a separate unused email and enter a password of at least 12 characters and at most 72 UTF-8 bytes. Type `CREATE` only after confirming the email and database. Enter at the name prompt cancels setup.

The command never promotes existing accounts and stops if any admin already exists, including an inactive admin. It reserves one bootstrap document ID so concurrent setup attempts cannot insert two accounts. No HTTP registration route is added. Use the normal login screen to verify the dashboard.

### Staging admin and farmer review rollout

Run `npm --prefix backend run admin:staging` from the project root in a private development terminal. Append `-- --check` for read-only counts. Only the verified Atlas host is taken from the development configuration. Enter the password for `km_app_staging` at the hidden prompt. The command verifies the staging database, identity and grants and reports how many in-stock listings meet the approval rule. It does not save the Atlas password or change the local configuration.

If there is no admin, the interactive command offers to create the first one in `kisanmitra_staging`. Use a separate unused email and an independent password for the web login. Check the database and email before typing `CREATE`. Sign in on the staging site to verify access. No migration password is needed.

1. Deploy the code with verification off first. Confirm an active staging admin exists.
2. Coordinate the Atlas grant and Render setting with the owner. The only additional action needed is `update` on `kisanmitra_staging.users` for the staging runtime role. Startup enforces exact grants, so an unmatched change can prevent a restart. Do not change development or migration roles.
3. Set `KM_FARMER_VERIFICATION=review` on the staging service and deploy. Staging requires an active admin to start in either review mode. In review-only mode, farmers can submit requests and admins can check them while current listing and checkout rules stay in effect.
4. In Farmer reviews, check how many listings would be hidden. Complete independent checks before approving. Switch to `KM_FARMER_VERIFICATION=1` only when ready, then verify the catalogue and checkout again. To pause enforcement, return to `review` with the same grants. To fully disable reviews, coordinate removal of the extra grant if profile edits are also off.

## Run local and network sites together

Install dependencies in backend and frontend first. Stop any Kissan Mitra API already using port 5000. From backend run `npm run both -- --admin` to set up the **local** admin interactively. After initial setup use `npm run both`. A temporary frontend build is served from both Express processes, so you do not need to start Vite separately. Restart the command after frontend source edits.

| Browser address | Database |
| --- | --- |
| http://localhost:5000/login | Local test replica set on port 27018 |
| http://localhost:5001/login | Configured network database from MONGO_URI, typically Atlas |

Use the colored label and browser port to check the environment before saving changes. The two sites have separate browser storage, logins, data and sessions. There is no automatic data copying or synchronization. Network actions affect real configured data. The network site requires a valid backend/.env and network access. If network startup fails, the local site stays available. After resolving connectivity, restart the command to retry. Both web servers bind to loopback and stop with Ctrl+C. Neither URL is public.

## Offline development with a separate database

On a trusted personal machine, install backend and frontend dependencies once with npm ci in each directory. From backend run `npm run local -- --admin` to start a dedicated single-node replica set, optionally create its first admin and launch the API. On later runs use `npm run local`. In another terminal run `npm run dev` from frontend. Open http://localhost:5173/login. Use Ctrl+C to stop.

This launcher uses the Windows MongoDB Server 9.0 default executable or MONGOD_BIN. On other systems it uses mongod on PATH or MONGOD_BIN. It checks port 27017 without changing that service. The separate database kisanmitra_local listens on loopback port 27018 and stores files under %LOCALAPPDATA%/KissanMitra/local-db on Windows or ~/KissanMitra/local-db elsewhere. The API binds to 127.0.0.1:5000. Sign in again after restart because the local session secret rotates.

Use only disposable development data. Local MongoDB has no database authentication and is accessible to other processes on this computer. Do not expose it to the network. Atlas accounts and data are separate. This command does not edit .env or synchronize databases. The regular admin and dev scripts still use your configured database.

## Local development with a configured database

Use Node.js 24, npm and a transaction-capable MongoDB deployment. Use an Atlas cluster or a configured replica set. A standalone MongoDB server cannot run checkout transactions.

Run these commands in PowerShell from the repository root. For first-time setup, copy the backend example only if the local file is missing.

```powershell
Set-Location backend
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Put the generated value in JWT_SECRET in backend/.env. Set MONGO_URI to your database connection string, including the database name. Keep secrets out of Git. Start the API with `npm run dev`. The default API port is 5000.

In another terminal at the repository root, run the frontend.

```powershell
Set-Location frontend
npm ci
npm run dev
```

Open http://localhost:5173. For a different development origin, set CLIENT_URL on the backend. VITE_API_BASE_URL can override the API base in the frontend and must include /api/v1.

## Verification

From frontend run `npm run lint` and `npm run build`. From backend run `npm test`. The integration suite starts a private, temporary MongoDB replica set when MONGOD_BIN points to a local mongod executable. It skips that suite if the executable is unspecified. Never point the tests at a shared database.

```powershell
$env:MONGOD_BIN = (Get-Command mongod -ErrorAction Stop).Source
npm test
```

## Deployment

For a single Node service, keep both project directories together. Run the following from the repository root during the build stage.

```sh
npm --prefix frontend ci --include=dev
npm --prefix frontend run build
npm --prefix backend ci --omit=dev
```

Leave VITE_API_BASE_URL blank for a same-origin build. The production browser uses /api/v1. Include frontend/dist in the runtime image.

| Runtime setting | Value |
| --- | --- |
| NODE_ENV | production |
| KM_ENV | staging or production, matching the database name |
| SERVE_FRONTEND | true for the combined site, false for API only |
| CLIENT_URL | Exact public HTTPS origin without trailing slash |
| MONGO_URI | Connection string supplied by the host's secret manager |
| JWT_SECRET | Random secret of at least 32 characters |
| PORT | Host-assigned port, default 5000 |

Start with `npm --prefix backend start`. Use /api/health for readiness. Expect HTTP 200 with database connected, or HTTP 503 during disconnection. Set up HTTPS at the hosting layer. Confirm database access from the host. Test direct navigation to /orders and /farmer/dashboard and verify a checkout using disposable staging accounts before releasing.

## Staging deployment and smoke test

The root render.yaml defines one free Node web service for the React build and Express API. Deployments from main are manual. The host supplies RENDER_EXTERNAL_URL unless CLIENT_URL overrides it. JWT_SECRET is generated by the host. Keep MONGO_URI in the host secret settings, scoped to km_app_staging on kisanmitra_staging. Never supply migration credentials to the web service. Check host connectivity to Atlas before testing.

The staging banner and noindex header identify the test environment. They do not restrict access. Use dummy data only. Keep live payment credentials and local simulators disabled. Staging accepts only Razorpay test keys.

After deployment, replace the example origin and run from the repository root.

```sh
npm --prefix backend run staging:check -- https://staging.example.com
```

The check makes anonymous GET requests for database health, staging headers, the frontend bundle, direct page loads, the catalogue, the first available product’s reviews, protected orders and payment options, and an unknown API path. It does not verify browser rendering or application writes. Test those separately with disposable staging accounts.

## Database deployment checks

From backend, use `npm run db:check` in a separate terminal. It reads the configured MONGO_URI and never starts a server. No collection, index or application data is written. It checks ping, topology, a snapshot read transaction across the four application collections and the index definitions. Exit 0 means these checks passed, 1 indicates a configuration or connection error and 2 lists missing collections or indexes. A review result does not block normal development. A pass cannot confirm write rights, backup policy, capacity or reachability from another machine.

| Target | KM_ENV | NODE_ENV | Database |
| --- | --- | --- | --- |
| Local launcher | development | development | kisanmitra_local |
| Existing network development site | development | development | kisanmitra |
| Staging host | staging | production | kisanmitra_staging |
| Production host | production | production | kisanmitra_production |

The local launcher selects its own URI. The network launcher rejects deployment configurations. Existing development configurations can omit KM_ENV. NODE_ENV=production without KM_ENV selects production. Run staging and production with npm start and separate host secrets. The configured database must match the target. Neither deployed environment automatically creates collections or builds indexes during startup. Existing data is never copied by these scripts.

### Manual farmer verification (BR-01)

This policy defaults to off. To enable it on the local site at port 5000, run the following from the repository root. Include `--admin` for first-time local admin setup.

```powershell
npm --prefix backend run both -- --admin --verify-farmers
```

For later launches use `npm --prefix backend run both -- --verify-farmers`. Leave `--verify-farmers` on each time you want to enforce approvals. Restarting without this option restores normal listing access even if a review is pending. Saved review records persist. The local switch does not configure the network site on port 5001.

1. As a farmer, open My profile, confirm your saved details and select Request verification.
2. As an admin in a separate browser profile, open Farmer reviews. Match the request reference with the farmer, then independently check identity and farming activity offline. The reference only identifies a request. Define the evidence policy before rollout. The app does not perform automated KYC or request identity documents or ID numbers.
3. Confirm the check to approve, or choose a reason to reject. The farmer can refresh the status, resolve the issue and resubmit. A new request replaces the previous rejection. The server rejects decisions on obsolete requests.

While enabled, only active, approved farmers can publish or reactivate listings. Marketplace search, nearby results, product details and new checkouts exclude unapproved farms. Existing listings and stock remain stored. Farmers can manage existing orders. Saving farmer profile edits clears the current review, so another approval is needed.

For network or hosted environments, arrange the collection-level `users.update` grant with the database owner first. Configure `KM_FARMER_VERIFICATION=1` consistently on all servers sharing the database and in their permission audit environment. Confirm admin access before enabling. This option does not enable profile editing.

### Orders, notifications and profile

Search My Orders by crop or order ID. The Returns filter includes all return decisions. Open Track Order for the recorded timeline and available actions.

The in-app bell shows the latest 50 status changes visible to the signed-in account. It refreshes every minute while the tab is visible and when the inbox opens. Read markers stay in that browser, scoped to the account. No email, SMS or push service is required.

The local launcher enables profile changes on port 5000. By default the network server and deployed sites show a read-only profile. When enabled, PATCH /api/v1/auth/me updates only the signed-in user's name, optional Indian mobile number and locality. A farmer's name and locality are visible on listings. Buyers can review prefilled contact fields before checkout. Previous order addresses stay unchanged.

### Database permission audit

From backend, run `npm run db:permissions` using the configured MongoDB application identity. This is independent of the Kissan Mitra buyer, farmer and admin logins. The command requires TLS verification and reads [connectionStatus](https://www.mongodb.com/docs/manual/reference/command/connectionStatus/) with showPrivileges. It does not modify roles, read customer records, perform test writes or print account names, role names, hosts or URIs.

The baseline assumes pre-created collections and indexes. These privileges cover current application operations and startup index checks.

| Collection | Expected actions |
| --- | --- |
| users | find, insert, listIndexes, plus update when profile editing or farmer verification is enabled |
| products | find, insert, update, remove, listIndexes |
| orders | find, insert, update, listIndexes |
| testreceipts | find, insert, update, listIndexes |

For optional network profile edits, the database owner must approve the additional collection-level update permission on users for that runtime. Set KM_PROFILE_EDITS=1 consistently in that server and its audit environment only after arranging the grant. The offline db:plan command reads this flag from the shell. The flag makes the audit require users.update and leaves migration grants unchanged. It does not assign Atlas roles. With both profile editing and farmer verification disabled, the original baseline applies.

Exit 0 means the reported grants match the baseline. Exit 1 means the audit could not run. Exit 2 flags missing or broader permissions, unavailable metadata or a TLS issue. A built-in database-wide readWrite role may cover all required operations and still produce REVIEW. Extra schema permissions can be intentional for development bootstrap. Use a separate migration identity for deployment. Do not grant administrative privileges just to make the check work.

For a read-only check before switching development credentials, run `npm run db:verify-dev` from backend in an interactive terminal. Use the new Atlas database password at the hidden prompt. This checks only `km_app_dev` on the configured Atlas SRV host and `kisanmitra`, with verified TLS and admin as the authentication database. It checks the authenticated identity, grants, snapshot reads and indexes. It does not save credentials, change .env or switch running servers. Never supply a password on the command line.

After a successful development check, keep the previous credentials in a password manager for rollback. Run `npm run db:use-dev` in backend to replace only the credentials in the single Atlas MONGO_URI line in backend/.env. The command tests the resulting URI before saving and leaves the Atlas accounts unchanged. Restart the running backend and run `npm run db:permissions`. The restricted runtime checks existing indexes without creating them. Actual application writes still need separate testing.
The audit is advisory. It does not test real writes, Atlas project access, cluster restrictions, IP allowlists, backups, or user roles in the website. Review those independently. Before replacing an existing credential, test the candidate against an isolated staging database with db:check, db:permissions and a disposable account checkout and cancellation. Keep the previous deployment settings available for rollback until the replacement is verified.

### Existing development indexes

For the existing development database, first run `npm run db:check` in backend. If the only missing definitions are the two product listing and two order history compound indexes (or a subset), run `npm run db:indexes -- kisanmitra` during a quiet period. This is an explicit database change. The script compares the configured database name with the command argument, skips unexpected schema differences, adds only missing allowlisted indexes and repeats the audit. It does not edit records, drop indexes or create missing collections in development. Builds consume database storage and can add temporary load. If interrupted, check again and rerun to add the remaining indexes. Use `npm run db:check` for an independent read-only confirmation. Do not change deployment settings to run this command.

### Development backup and isolated restore drill

On a trusted personal computer, run `npm run db:backup -- kisanmitra` from backend. The command reads only the development database named kisanmitra. It requires snapshot transaction support and index inspection rights. Choose a unique passphrase of at least 16 characters and enter it twice at the hidden prompts. Store it separately in a password manager. It cannot be recovered from the file.

The command saves a timestamped encrypted .kmbackup file under %LOCALAPPDATA%\KissanMitra\backups on Windows or ~/KissanMitra/backups when LOCALAPPDATA is unset. It reads users, products, orders and testreceipts together in a snapshot transaction. The limit is 32 MiB of BSON across those collections. The format uses scrypt and AES-256-GCM. No database connection string is stored. Keep the file private and copy a verified backup to separate protected storage. Each run makes a new file. Review retention and free space yourself.

The same command reopens the file and restores it to a fresh authenticated MongoDB process on a random loopback port. The drill needs mongod (Windows default Server 9.0, or set MONGOD_BIN to its executable). It rebuilds the required application indexes, compares all BSON documents and removes the temporary instance. Keep the terminal open until PASS. The temporary database contains sensitive data. A forced interruption can leave temporary files in the system temp directory under km-drill-*. An encrypted file alone does not prove the drill passed.

To retest offline use `npm run db:restore-test` for the latest saved file or `npm run db:restore-test -- FILENAME.kmbackup` for a specific backup in that folder. The drill cannot write into a running database. It does not restore data permanently. It excludes custom indexes, unrelated collections, database roles, browser carts, external images and the UPI Lab ledger. Use an independent managed backup and recovery plan for deployment. See [MongoDB Atlas backup options](https://www.mongodb.com/docs/atlas/backup-restore-cluster/).

### Staging and production database setup

From backend, run `npm run db:plan -- staging` or `npm run db:plan -- production` to print a role checklist offline. This command never opens .env or contacts Atlas. Configure each role for the exact database and four named collections shown in the plan. Leave wildcard permissions off. Use a separate account per role and per environment, restricted to the intended cluster. Assign only that custom role.

| Job | Identity | Required checks |
| --- | --- | --- |
| Prepare schema | Environment-specific migration user | find, listIndexes, createCollection and createIndex on each collection |
| Run API and db:check | Environment-specific runtime user | Exact runtime baseline above |

Supply NODE_ENV=production, the matching KM_ENV and MONGO_URI through the deployment job's environment. The deployment database CLI skips the laptop .env when these deployment flags are supplied. Use the migration URI only in the setup job. The API host must receive the runtime URI and its own JWT_SECRET. Never expose either URI in frontend settings or command arguments.

Deployment db:indexes checks migration grants before changing schema. Deployment db:check and startup check runtime grants. All three stop if privilege metadata is unavailable, incomplete or too broad. Database access in development is unchanged. A passing database check does not verify Atlas project settings, cluster restrictions, backups, actual application writes or deployment connectivity from another host.

#### Bootstrap staging on the existing development Atlas cluster

Only when staging shares the development Atlas cluster, run `npm run db:staging -- kisanmitra_staging` from backend on a trusted development machine. This writes missing staging collections and indexes. For a separate cluster use the deployment job below instead.

The command reads the Atlas SRV host from the development backend/.env file. Enter the password for km_app_staging first and km_migrate_staging second at the hidden prompts. Neither password is saved. Both accounts must authenticate with the exact role permissions above before any schema changes. The runtime account then verifies collections, indexes and snapshot reads. If interrupted, rerun to complete missing definitions. No records are copied, no indexes are dropped and the development file stays unchanged. This check does not test application writes or deployment host connectivity.

### Release procedure

1. Provision separate staging and production targets and credentials. Scope the runtime user to its own database and cluster, with application reads and writes and index inspection. Use a separate migration identity with collection and index creation privileges. Require verified TLS and restrict network access to the deployment host. Use different JWT secrets. Keep deployment secrets out of the laptop development file.
2. Run the read-only check from staging with the runtime identity. Missing collections are expected on an empty database. For a fresh staging database run `npm run db:indexes -- kisanmitra_staging` using migration credentials. This creates missing collections and indexes, including unique email, product search, sorted listings and order history. It never drops indexes. If a conflicting index, duplicate email or permission error stops preparation, review before retrying. Earlier successful operations remain. Repeat the read-only check with the runtime identity.
3. On staging, use disposable accounts to verify registration, listing, checkout, cancellation, inventory restoration, authorization and server restart. Check query plans and response times with representative data. Never seed production with development records or lab receipts.
4. Before production changes verify the actual backup plan, retention, last successful backup, restore access and acceptable data loss and downtime. Restore into an isolated target, validate collection counts, indexes and sample order totals, and record recovery time. Keep customer data restricted. Never restore over the source during a drill.
5. After review, repeat the migration procedure for the exact production name with production credentials and a verified recovery point. Validate from the production host before sending traffic. Stop rollout on a failed check. Roll back the application version first when compatible and keep existing data and indexes intact.

## Daily mandi reports

The optional feed uses the Ministry of Agriculture and Farmers Welfare [daily mandi dataset](https://data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi). Generate your own API key through data.gov.in and set MANDI_API_KEY in backend/.env only. Keep this value out of Git, browser code and screenshots. Restart `npm run both` from backend. The two sites use the same public feed independently of their databases.

Open /mandi-prices or GET /api/v1/mandi-prices. Optional parameters are state, district, market, commodity (exact report labels) and page (starts at 1, 20 records per page). Compare a result with the official report for the same arrival date, variety, grade and market. Prices are in rupees per quintal. Reporting dates may lag. The fetch timestamp indicates when the server received the report.

Each server caches up to 100 pages in memory for 15 minutes. If refresh fails, a warning identifies saved results fetched less than 24 hours ago. Without usable results the API returns 503. Other marketplace routes still work. Run npm test from backend for fixture tests. A valid key is needed for a live provider check.

## Checkout retries and recovery

All clients sending POST /api/v1/orders must supply a UUID in Idempotency-Key or attemptId. If both are supplied they must match. Reload older checkout pages after updating. Reuse the same key and identical payload for retries only. A new purchase needs a new key. The server scopes receipts to the authenticated buyer, including cash on delivery, and returns the original order IDs on a successful replay. Changing the items, address or payment method for a reserved key returns 409. MongoDB commits receipt order IDs and stock changes together. The original testreceipts collection is retained for compatibility.

After a network error, reopen Checkout in the same tab. It checks GET /api/v1/orders/attempts/:id and redirects to My Orders for a completed attempt. Retry same checkout sends the original request only when the cart still matches. A pending marker stays in browser storage per buyer. The delivery draft is saved in session storage for the current tab until resolved or signed out. If the draft is missing, check status or use Close attempt before starting over. POST /api/v1/orders/attempts/:id/close blocks late submissions for that key. It cannot cancel a committed order. Closing an unresolved lab attempt requests a ledger check. Different IDs, devices or cleared browser storage cannot be automatically correlated. Check My Orders if uncertain.

## Local payment simulator

Run `npm run both` from backend. On port 5000 sign in as a local buyer, add a local listing and open Checkout. Enter dummy delivery details. Cash on delivery remains the default. Select Decline or Cancel and run the test to keep the cart and stock unchanged. Approve creates local orders, clears the cart and deducts local inventory. Cancelling a placed test order as its farmer restores stock and marks that order void. Test orders are included in local dashboard counts.

This simulator uses no payment credentials or external provider. It is enabled only by the local launcher. The network site on port 5001 and standard server reject simulated payments. A receipt groups the split orders for recovery across refreshes.

## Optional UPI Lab integration (local development)

[UPI Lab 0.1.0](https://pypi.org/project/upi-lab/0.1.0/) is an independent simulator running as a second process. It uses fictional accounts. No real UPI account, phone number, banking PIN, API key or merchant signup is used. This does not test a commercial payment provider.

In a separate PowerShell window, use Python 3.10+ to install the demo service once outside the repository and start it:

```powershell
$lab = Join-Path $env:LOCALAPPDATA 'KissanMitra\upi-lab'
python -m venv "$lab"
& "$lab\Scripts\python.exe" -m pip install "upi-lab==0.1.0"
& "$lab\Scripts\upilab.exe" serve --host 127.0.0.1 --port 8077 --db ":memory:"
```

On later runs only the first and last lines are needed. Leave this terminal open. In backend run `npm run both -- --upi-lab`. On port 5000 sign in as a local buyer and use dummy delivery details. Choose UPI Lab at checkout and run the test. Compare the transaction ID in My Orders with the demo ledger at http://127.0.0.1:8077. Normal startup and port 5001 keep this option disabled.

One lab transaction covers all farms. The backend uses catalogue prices in paise, built-in lab fixtures and an opaque retry key. It checks transaction status and amount before committing local orders. A failed verification rolls back MongoDB stock changes. The lab ledger is independent of MongoDB. The local refund process below checks for unmatched demo debits. Restarting the in-memory lab resets its demo balance (initially ₹5,000) and references, while local orders remain. Use a new checkout after a declined attempt. For offline testing without Python use the built-in simulator instead.

### Local test refunds and reconciliation

Keep both the lab and the local launcher running with --upi-lab. Cancel a new placed or accepted lab order as its farmer or an admin. Cancellation restores stock in MongoDB and queues the order for a demo refund. The buyer, farmer and admin see pending or confirmed status on the order. Refresh My Orders to see later changes. COD and built-in simulations have no lab debit.

For split orders the local backend compares the original ledger entry, buyer checkout key, order totals and earlier refunds. It requests only the unpaid portion of the cancelled farms' totals. The local process checks outstanding entries every 30 seconds and on startup. Closing an uncompleted lab checkout triggers an immediate check. Unfinished lab attempts expire after 10 minutes and a matching successful demo debit without an order is eligible for a full reversal. On startup the local UPI Lab launcher also queues older cancelled lab orders missing refund status when their original receipt is present. This does not restore stock again. It requires the ledger containing the original debit. A second backend blocked by port 5000 cannot run this worker.

This is a local demo. Use an isolated UPI Lab ledger and avoid manual refunds during a test. A lost refund response is reconciled against the ledger. If a request may have been sent but no matching reversal can be confirmed, the order remains pending for manual review. Do not submit a second refund blindly. In-memory lab history disappears on restart. Keep the original lab session open through verification. For future sessions you can replace ":memory:" with "$lab\demo.db" to preserve new lab entries across restarts. The scanner is intended for small test ledgers under 10,000 events. No real funds are involved.

## Remaining work

- The homepage has illustrative crop cards. The marketplace uses database listings. Verify the daily mandi feed with a configured key before release.
- Live payment processing is pending. Development has a test-only gateway.
- Carts are stored per buyer in the current browser. Cross-device sync is pending.
- Public hosting, production database connectivity, HTTPS and a post-deployment smoke test remain unverified.

The assignments directory contains separate coursework. Launch instructions above apply to the main frontend and backend.

### Nearby crops and farmer reports

See the [SRS review and acceptance gaps](docs/SRS-review.md).

On My listings, use No area to find crops that need an area. While at the farm, edit the listing, select Use farm location and save. Review the locality first. Changing it clears the area. Use Remove area and save to opt out. Older listings continue working without a data migration.

In Marketplace, choose the distance range and select Use my location. Allow browser access on localhost or HTTPS. The radius applies to approximate straight-line distance and does not promise delivery. The server applies range and catalogue filters before pagination. A blocked location request still allows ordinary text search. Clear location or reload to forget the search center.

On the farmer dashboard, select the sales report period and use Export CSV. Order demand uses placement dates. Delivered sales use delivery dates. The comparison covers the immediately preceding period of equal length using India calendar dates. Names are grouped ignoring case. Test payments are excluded. My listings includes an adjustable low-stock filter, initially 10 kg.
