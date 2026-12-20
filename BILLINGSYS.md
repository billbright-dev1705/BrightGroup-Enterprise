# BillingSys merchant release

The shop owner routes are independent of employee sign-in. Existing employee records and tickets are never linked automatically. A verified Clerk user controls only the shop keyed to that user ID. Online Store, Agentic and WhatsApp authentication are disabled. This release records external payments and full returns in INR. It does not process funds or generate GST tax invoices.

## Routes

- /billingsys opens merchant login. /billingsys/create checks an Indian mobile number before profile creation.
- /admin loads the owner's store after login. /admin/preview is a separate in-memory sandbox. Reloading resets its changes.
- /employees.html and /counter.html remain the staff tools.
- /api/billingsys returns the application shell on GET. JSON POST requires the configured Origin. The only public action is the rate-limited phone availability check.

## Managed email access

For the BrightGroup-Enterprise database, configure BILLINGSYS_SUPABASE_SECRET as a sensitive production-only variable. An optional BILLINGSYS_SUPABASE_PUBLISHABLE must be from the same project. These settings take precedence over the general Vercel integration. Never copy production keys into a preview.

The live merchant login is /billingsys/email. Supabase validates credentials, then a server-only membership check gates shop access. A test membership receives sample stock and saves separate practice receipts. Ordinary merchants start empty. A test session cannot use account administration. Each managed session expires within an hour. Set BILLINGSYS_EMAIL_DISABLED=true and redeploy to stop managed access.

An operator requests an email link from /billingsys/owner. Allow only the exact callback in Supabase Authentication URL Configuration. A confirmed user, an email OTP session and an entry in the private operator allowlist are all required. Removing the allowlist entry blocks subsequent operator calls. Operators can provision individual shops and see sign-in totals and the latest 100 accounts in /admin/platform. Verify each recipient before creating an account and deliver credentials separately. No invitations are sent by the create form. For managed accounts, password support is administered through Supabase.

Public pages and /admin/preview use Vercel Web Analytics with query strings and fragments removed. Private access, account administration and merchant records are excluded. Account activity comes from server logins, independently from analytics.

Choose an industry in Settings to label the order reference. Saved receipts preserve the label. References are searchable and included in sales CSV exports. No automatic shipping, production scheduling, licence delivery or marketplace integration is implied.

## Clerk phone activation

1. Use a dedicated Clerk application. Enable phone as the required identifier, SMS verification for India, first and last name, passwords and password recovery. Set email to optional. Enable bot protection and test the challenge. Check SMS delivery and fees with a controlled test number. Use a live Clerk instance and configure its domain for production.
2. Apply the billingsys_owner migration once to the BGOC project. The backend uses private tables through service-only RPCs. No browser code receives the database secret.
3. Store CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY, SUPABASE_SERVICE_ROLE_KEY and BILLINGSYS_HASH_KEY in Vercel for the correct environment. Use a dedicated stable random secret of at least 32 bytes for BILLINGSYS_HASH_KEY. Rotating without migrating existing digests prevents access. BILLINGSYS_ORIGIN must match the exact HTTPS deployment origin without trailing slash. The default is https://brightgroup-tau.vercel.app. Set BILLINGSYS_ENABLED=true only for a configured environment and redeploy. Missing configuration fails closed. Vercel production rejects Clerk test keys.
4. In staging point the RPC base at a separate staging project before testing. Exercise duplicate detection, SMS, password recovery, logout, MFA, revoked sessions, two isolated shops and a sale retried after a disconnect. Confirm stock and history after reload. Check a real printer, backup restore and merchant support procedures. Verify that phone lookup limits, SMS budget alerts and bot controls are effective. A duplicate-number warning reveals account membership. Review this with the privacy owner before launch.
5. Run npm run check, npm test and npm run build. Install Playwright locally and use Chrome to run node tests/ui.cjs and node tests/merchant.cjs. The latter intercepts the Clerk SDK and account endpoints using synthetic data. These tests cannot certify live SMS or real tenant access.
6. To suspend merchant access set BILLINGSYS_ENABLED=false and redeploy. Keep the private tables and history. Staff services are separate.

## Operating limits

This stage supports one owner per shop, up to 2,000 entries per directory, 100 drafts and a bounded shop snapshot. Event history is append-only. The client loads receipt history in batches of 100 for reports. Large shops require server-side reporting and pagination before onboarding. Campaigns are manual attribution, Markets are local sales regions and Content is reusable receipt text. No customer communications are sent. Add dedicated retention, deletion, export and support procedures before collecting customer information.

## Screen and source map

The line numbers below refer to the version introducing custom items. Function names provide stable landmarks after later edits.

| Screen | Source and lines | Workflow |
| --- | --- | --- |
| Public home, Billing and Desk | web/pages.tsx 15–130 | Navigation, product pages, pricing and help |
| Merchant access | web/merchant.tsx 30–112, Access | Phone → account availability → name and password → SMS verification. Returning owners use password login with recovery and second factor support. |
| Session entry | web/merchant.tsx 113–133, boot | Load Clerk or open the practice shop |
| Navigation and search | web/admin.tsx 266–315, results and body | Ctrl K, page selection, mobile sidebar, account controls and locked channels |
| Dashboard | web/admin.tsx 171–189, home | Setup actions and today's shop metrics |
| Orders | web/admin.tsx 164–170 and 208–216, history and ordersPage | Resume a draft, find a receipt by customer, product, tag or note, and open details |
| Products, Customers, Growth, Discounts, Content and Markets | web/admin.tsx 60–71 and 190–207, editFields and directory | Create, edit, archive, search and export records |
| Sales reporting | web/admin.tsx 217–229, analytics | Filter dates, compare payment methods and export net sales |
| Counter | web/admin.tsx 230–265 and 316–329, counter | Scan an SKU or add a custom item. Attach a customer, tags, internal notes and promotion. Save a draft or record external payment. |
| Receipt builder | web/admin.tsx 39–52 and 72–88, Paper and SettingsForm | Edit store details, paper size, SKU visibility, footer and accepted methods |
| Order details and return | web/admin.tsx 334–344 | Review internal details separately from printable receipt. Record a full refund after returning the funds separately. |
| Shop data | web/admin.tsx 111–157, load and save | Load history and retry uncertain saves with the original request ID |
| Server | api/billingsys.mjs 34–99, identity, run and handler | Verify the owner and load or commit that owner's records |
| Billing rules | lib/retail.mjs 58–146, quote and apply | Reprice catalogue items, validate custom lines and totals, issue numbered receipts and update stock |

Custom items belong only to one order and never adjust inventory. Drafts do not reserve stock. Resuming a draft recalculates catalogue prices. Internal notes and tags are visible to the shop owner in order details and omitted from printed receipts and sales CSV files.
