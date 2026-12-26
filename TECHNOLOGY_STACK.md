# Bright Group production stack and security log

23 December 2026 · Bright Billing, POS, employee accounts and Bright Desk

## Current technology

| Layer | Implementation | Responsibility |
| --- | --- | --- |
| Web | React 19.2.8, TypeScript 5.9.3, CSS, Lucide, esbuild | Public pages use static HTML and hydration. The merchant dashboard and POS share one register. Employee tools use browser JavaScript. |
| Hosting | Vercel static hosting and Node.js functions | HTTPS, request routing, response headers and same-origin APIs |
| Identity | Supabase Auth, Google OAuth, email verification and authenticator apps | Sign-in and verified user identities |
| Storage | Supabase PostgreSQL, row-level security, database functions and pg_cron | Tenant data, receipts, subscription review, audit events and trial retention |
| Billing | Integer paise, qrcode-generator and manual ICICI UPI reconciliation | Create an amount-specific request and confirm the matching bank credit |
| Delivery | GitHub and Vercel | Versioned source, reviewable dependency updates, type checks and build |
| Messaging | Supabase SMTP and optional WhatsApp template integration | Authentication email and opt-in receipt references. Merchant email drafts open in the mail app. |

## Changes in this release

- The platform owner opens a single-use email link in the browser that requested it. A verified authenticator code and an active allowlisted identity are required before a privileged session is issued. The next sign-in includes setup if no verified authenticator exists. Employee administrators also use authenticator verification.
- Login limits apply independently to a network and account, with shared database counters for password sign-in and verification attempts. Per-instance burst limits supplement those counters. A blocked attempt does not mark a payment or create a sale.
- Session cookies use Secure, HttpOnly and SameSite. A short-lived callback verifier uses Lax for the return from the identity provider. Both APIs check request origins and require session-bound CSRF proof for authenticated changes.
- Merchant access derives the workspace from the verified account. Employee requests use the employee identity with PostgreSQL policies and explicit organization filters. Data values pass through typed RPC arguments or validated API fields. Staff roles and merchant access stay separate.
- Billing calculates totals server-side and records order requests once. The earlier subscription terms and seven-day trial remain unchanged. Only an administrator matching the exact UTR and amount to the bank statement can approve a pending payment. A screenshot, message or browser redirect cannot grant access. POS card and UPI selections record payments taken elsewhere. The application has no card number or CVV form.
- Both APIs emit structured events for failed requests and administrator activity. Fields include request ID, action, status and available internal actor or record IDs. Keep credentials, request bodies, customer contact data, OTPs and bank references out of logs. Existing database events provide receipt history and selected staff activity.
- Pages request same-origin scripts, deny framing and disable unnecessary browser permissions. Managed screens allow inline style attributes for the layout. Responses carrying private data use no-store.
- Removed the superseded checkout editor and consolidated shared request checks. TypeScript rejects unused locals in the web build. Weekly Dependabot proposals require review. Keep credentials, database exports, backups and local testing scripts outside version control.

## Verification record

| Check | Result |
| --- | --- |
| Automated functional checks | 45 Node tests passed, covering account flows, role decisions, payment review, POS, request handling, logging and configuration. Auth and database calls in unit tests use fixtures. |
| Build | Strict TypeScript and local frontend compilation passed. Vercel runs the production build with a non-payable QR fixture. |
| Provider settings | Email confirmation, Google provider, authenticator enrollment and both login callback URLs verified in Supabase. |
| Edge | Vercel manages baseline DDoS protection. No custom firewall rules were listed at review. |
| Operator acceptance | Complete the first authenticator enrollment privately. Confirm the dashboard opens, then sign out and sign in again. Keep recovery access to the Supabase project separate. |
| Payments | Manual statement review remains active by owner decision. Hosted checkout and webhook settlement are deferred. |
| Recovery | Procedure documented below. No data export or restore drill was performed for this release. |

## Backup and restore procedure

1. Assign a backup owner, approve private storage in a separate access boundary and set a retention period consistent with the trial deletion policy. Set an initial target of one daily backup. Record a recovery time target before the first drill.
2. Use the [Supabase backup guidance](https://supabase.com/docs/guides/platform/backups) to choose managed backups or a scheduled private export. Inventory roles, grants, schema, application data, Auth identities, private schemas, policies, functions, triggers and schedules. Include storage objects separately if used. Document how to restore provider settings and secrets through the approved secret manager.
3. Run from a restricted job with dedicated credentials. Encrypt before writing to backup storage, separate key administration from backup access, deny public access, enable retention protection and alert on missing, incomplete or unreadable copies. Keep customer data out of repositories, build artifacts and logs.
4. For the first drill and at least quarterly, restore a selected copy into an isolated non-production project with external messages, payment actions, cleanup schedules and public access disabled. Verify integrity, record counts, ownership, receipt totals and subscription expiry. Use dedicated test identities to check normal access by role. Reconcile post-backup deletions before considering any recovery to production.
5. Record the backup date, restore duration, recovery point, verification results, owner and follow-up actions. Delete the isolated copy under the approved retention policy. Require explicit approval before any production recovery.

## Operations checklist

- Review failed sign-ins, rate limits, administrative changes and payment approvals. Configure alerts and restricted log retention with a suitable destination. Rotate credentials through the provider dashboards. Remove unused integrations only after confirming which applications depend on them.
- Review dependency patches weekly. Run `npm run check`, `npm test` and `npm run build` before release. Generate and verify an npm lockfile in a registry-connected environment before adopting `npm ci`.
- For a custom sending domain, verify the sender, include the actual sending provider in SPF, enable DKIM and review aligned DMARC reports before enforcement. DNS for a consumer Gmail sender is managed by Google. See [sender requirements](https://support.google.com/mail/answer/81126).
- For future [hosted checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/), use server-created orders, verified signed webhook events, captured status, exact INR amount and order matching, and transactional deduplication. Keep card entry on the provider's page and reconcile settlement records before retiring manual review.

This log records implemented controls and outstanding operational checks. It makes no claim of independent certification.


## Staged release · Desk, verification and search

These instructions cover the feature branch. Production remains separate.

- Set BILLINGSYS_SUPABASE_PUBLISHABLE and BILLINGSYS_SUPABASE_SECRET together. Store them only in the server environment. The employee function expects the default Supabase publishable and secret key maps. Confirm all consumers work before disabling legacy keys.
- Set BILLINGSYS_ORIGIN to the exact HTTPS origin. Configure BILLINGSYS_TURNSTILE_SITE_KEY and BILLINGSYS_TURNSTILE_SECRET for that host, including the enrollment action. Use Supabase email confirmation, Google and exact callbacks for /billingsys/email, /billingsys/owner, /billingsys/reset, /desk/login and /desk/reset. Site verification runs on the server. Never put live credentials in previews.
- In Preview use BILLINGSYS_STAGING_ instead of BILLINGSYS_ for each variable above. Also set BILLINGSYS_STAGING_SUPABASE_PROJECT_REF. Use a stable Vercel branch origin. Keep all preview variables restricted to the trusted branch. Use synthetic data and an isolated email sink. Apply migrations in order on the workspace foundation and deploy the matching employee function. Check anonymous access, owner boundaries, admin MFA, reset links, duplicate UPI references, trial cleanup and portal visibility before release.
- The two products have independent trial dates, pricing and payment review. Desk Plus costs ₹299 for one month. A Desk agent label is for assignment only. Existing staff accounts retain their separate staff portal. Website integration is a link to a hosted form. It permits submission only. No email or automatic reply is sent by that form.
- Require the release checks and preview on main. Review audit failures and enable repository secret scanning, push protection and MFA across providers. Configure operational alerts for login spikes, service failures and missed backups. Check the sender's authentication with the mail provider. Manage SPF, DKIM and DMARC only on a domain you control.
- Verify the commercial hosting plan, restore drill and privacy notice before launch. After promotion check public canonical URLs, structured data, sitemap.xml, robots.txt and the noindex headers on private routes. Submit the live sitemap from the verified Search Console property. Code rollback does not undo SQL changes. Prepare a tested database recovery before applying the migrations.
