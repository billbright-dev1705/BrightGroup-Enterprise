# BillingSys merchant release

The new shop owner routes are independent of employee sign-in. Existing employee records and tickets are never linked automatically. A verified Clerk user controls only the shop keyed to that user ID. Online Store, Agentic and WhatsApp authentication are disabled. This release records external payments and full returns in INR. It does not process funds or generate GST tax invoices.

## Routes

- /billingsys opens merchant login. /billingsys/create checks an Indian mobile number before profile creation.
- /admin loads the owner's store after login. /admin/preview is a separate in-memory sandbox. Reloading resets its changes.
- /employees.html and /counter.html remain the staff tools.
- /api/billingsys returns the application shell on GET. JSON POST requires the configured Origin. The only public action is the rate-limited phone availability check.

## Activation

1. Use a dedicated Clerk application. Enable phone as the required identifier, SMS verification for India, first and last name, passwords and password recovery. Set email to optional. Enable bot protection and test the challenge. Check SMS delivery and fees with a controlled test number. Use a live Clerk instance and configure its domain for production.
2. Apply the billingsys_owner migration once to the BGOC project. The backend uses private tables through service-only RPCs. No browser code receives the database secret.
3. Store CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY, SUPABASE_SERVICE_ROLE_KEY and BILLINGSYS_HASH_KEY in Vercel for the correct environment. Use a dedicated stable random secret of at least 32 bytes for BILLINGSYS_HASH_KEY. Rotating without migrating existing digests prevents access. BILLINGSYS_ORIGIN must match the exact HTTPS deployment origin without trailing slash. The default is https://brightgroup-tau.vercel.app. Set BILLINGSYS_ENABLED=true only for a configured environment and redeploy. Missing configuration fails closed. Vercel production rejects Clerk test keys.
4. In staging point the RPC base at a separate staging project before testing. Exercise duplicate detection, SMS, password recovery, logout, MFA, revoked sessions, two isolated shops and a sale retried after a disconnect. Confirm stock and history after reload. Check a real printer, backup restore and merchant support procedures. Verify that phone lookup limits, SMS budget alerts and bot controls are effective. A duplicate-number warning reveals account membership. Review this with the privacy owner before launch.
5. Run npm run check, npm test and npm run build. Install Playwright locally and use Chrome to run node tests/ui.cjs and node tests/merchant.cjs. The latter intercepts the Clerk SDK and account endpoints using synthetic data. These tests cannot certify live SMS or real tenant access.
6. To suspend merchant access set BILLINGSYS_ENABLED=false and redeploy. Keep the private tables and history. Staff services are separate.

## Operating limits

This stage supports one owner per shop, up to 2,000 entries per directory, 100 drafts and a bounded shop snapshot. Event history is append-only. The client loads receipt history in batches of 100 for reports. Large shops require server-side reporting and pagination before onboarding. Campaigns are manual attribution, Markets are local sales regions and Content is reusable receipt text. No customer communications are sent. Add dedicated retention, deletion, export and support procedures before collecting customer information.
