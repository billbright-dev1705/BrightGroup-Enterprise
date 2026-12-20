# BGOC Workspace

See [BillingSys](BILLINGSYS.md) for merchant configuration, release checks and service limits.

BGOC Workspace serves Bright Billing and Bright Desk. The public pages use React and TypeScript. The build renders HTML and bundles the interactive client with esbuild. The staff applications continue to use the same-origin /api/v1/workspace Node function and organization-scoped Supabase access.

## Local checks

Use Node 22 or 24. Run `npm install`, `npm run check`, `npm test` and `npm run build` from the repository root. The build replaces the generated public directory. For browser tests install Chrome and run `npm install --no-save playwright` followed by `node tests/ui.cjs`. The browser suite intercepts workspace API requests with fictional fixtures. Use a staging organization to validate actual persistence.

## Release procedure

Run node scripts/build.mjs and node --test tests/api.test.mjs. Use a dedicated Supabase staging project for preproduction checks.
For a fresh database, apply supabase/workspace-foundation.sql then the retail_counter migration.
Do not run the legacy employee_profiles bootstrap migration against this schema.
Deploy the create-employee function with JWT verification enabled. Restrict public signup in Auth.
Provision the verified owner through the Supabase dashboard and pair their user ID with
an active employee_profiles row for the correct organization, username admin, role admin.
Never auto-promote a signup based on email. Enroll an authenticator on first sign-in.
Require MFA for all administrators and test logout, expired sessions, disallowed roles and a second organization before admitting customers.

## Billing

The staff counter uses integer paise, database prices, one transaction per sale, an organization-scoped
request ID and stock checks. Use the SKU as a scan code. Review the 30 latest receipts or print to PDF.
This is a non-GST pilot, without return, prescription, batch, expiry or statutory tax workflows.
The sample checkout and service queue use fictional data in browser memory.
The WhatsApp handoff opens a draft with the receipt number only after customer consent.
No phone number for retail receipts is stored. Desk phone numbers are encrypted separately and masked in the public row.
Do not collect sensitive data in free text.

## Six-month access

Access applies to the shop, independent of sales at the counter. Existing lifetime organizations retain access.
No QR is shown until Bright Group confirms its merchant QR and amount. The operator must match the
organization, expected price, settled amount, reference and recipient in ICICI's merchant records.
Only after reconciliation, a database operator can call bgoc_private.confirm_icici_payment with the organization UUID,
unique transaction reference, amount in paise and reviewer ID. A repeated reference fails. The function
extends from the later of now and the current expiry by six calendar months. Never activate from email,
screenshots or a browser redirect. Refunds require reconciliation and review of any subsequent extensions.
Do not provide the confirmation function to app accounts.

## Operations before real use

- Set short Auth token life and provider rate limits, disable public signup, validate platform WAF rules, TLS and private networking. The API's in-memory throttles are per instance only.
- Keep secrets in managed vaults. Review privileged activity, native Auth audit events, private audit_events and request IDs. Configure alerts for abuse, 5xx and authentication failures. No secrets or customer payloads in logs.
- Confirm encrypted daily backups and independent copies, perform a staging restore and compare receipt counts, totals, policies and access. Agree recovery objectives with the owner.
- For an incident, freeze affected accounts and sales, revoke sessions and rotate affected credentials, preserve logs, reconcile with the bank and review customer and regulator notification with the privacy lead. Reopen after isolation and restore tests.
- Obtain policy, tax, retention and refund review. No payment processing, attachment uploads, automated messaging or self-service password resets are enabled. Verify business sender identity and opt-in records before enabling messaging.
- Use a dedicated staging project for identity tests. Verify the approved production hostname, security headers and redirects. Roll back the web deployment separately from the database. Never delete receipts to undo a release.

## Optional WhatsApp receipt references

Keep messaging off until the merchant has an approved utility template with one positional body parameter for the receipt number, documented consent, and a managed sender.
Configure WA_TOKEN as a protected server secret, WA_PHONE_ID, WA_VERSION, WA_RECEIPT_TEMPLATE, WA_LANGUAGE and WA_ORGANIZATION_ID for the approved organization in Vercel.
Only that organization sees the opt-in control. The server passes just the destination and receipt number to Meta. Customer numbers are not saved by Billing.
A committed sale survives a provider outage. An accepted message is not a delivery confirmation.
Replaying a sale never retries delivery. Check the provider before a manual resend.
