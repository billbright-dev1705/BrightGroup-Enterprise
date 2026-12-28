# Elloling release and operations guide

## Release evidence · 28 December 2026

Production has one Vercel origin and one Supabase project. Preview data must stay synthetic. Keep production secrets out of pull request builds and marketplace integration defaults. Review [the public response plan](https://brightgroup-tau.vercel.app/security) and [privacy notice](https://brightgroup-tau.vercel.app/privacy) with counsel before accepting sensitive workloads.

| Control | Evidence and remaining work |
| --- | --- |
| Tenant access | The HTTP test uses two fictional Billing identities and a stubbed data service. The separate PostgreSQL tests exercise real RLS, staff factor checks, private notes and subscription expiry. Run an authenticated staging smoke test with two test tenants before final acceptance. |
| Staff sign-in | Use a verified TOTP authenticator, a current Supabase session and the assigned organization. Complete enrollment privately. Never share an authenticator seed, recovery token or QR code in an issue. |
| UPI | The reviewer opens the bank statement independently. Compare payee, date, reference, amount and intended order. Investigate ambiguous credits. Approve once and verify the audit entry. Never accept screenshots or a typed UTR as proof. |
| Backups | The CI restore test recreates synthetic data in an isolated PostgreSQL cluster. It does not back up the production service. Confirm a managed snapshot date and retention before claiming production recovery capability. |
| Dependency maintenance | Weekly Dependabot checks cover npm and Actions. Review changes, test and merge separately. Confirm repository and account security controls in the owner dashboard. |

## Before disabling legacy keys

Inventory every production deployment, scheduled job, Edge Function and integration. Check deployed versions, provider settings, an authenticated Billing read and write, Desk staff MFA, the employee invitation path and payment reconciliation using controlled test records. Review Supabase usage for remaining legacy clients through a full job cycle. Disable legacy keys only after all clients pass and no requests depend on the previous pair. Prepare rollback using working modern keys. Never put privileged values into build output, logs or screenshots.

## Operating checks

- Enable Turnstile by configuring the public site identifier and server secret together for the exact allowed host. Verify the login challenge in isolation with test keys first. Verify invalid, reused and expired responses are rejected. Keep throttling and MFA enabled. Avoid sending production customer records through test environments.
- Use a dedicated Bright Desk Enterprise Formspree form, a verified recipient and server configuration. Rebuild when the form changes. Confirm one approved synthetic enquiry appears in Formspree and reaches its inbox. Retain only the contact details needed to respond. In email draft mode the visitor sends the email manually.
- Keep ticket uploads disabled until a private bucket, organization authorization, file type and size validation, malware scanning, expiring signed downloads and deletion procedures pass staging. Keep customer links scoped to explicitly authorized organizations. Never join merchants by phone or email alone.
- Review failed sign-ins, rejected claims and unexpected access changes daily. Alert the incident lead on anomalies. Verify access-restricted India-based log retention and retrieval separately. Remove request bodies, secrets, contact data and codes from telemetry.
- Verify domain ownership, SPF, DKIM and DMARC alignment with the actual email provider before enabling custom mail. Send only links to the authenticated portal in notifications. Review the hosting plan and budget before commercial launch.
- Each month run the synthetic restore job and review its record and permission checks. For real recovery, use approved isolated infrastructure with production controls, keep customer data out of staging, document recovery time and data loss, verify identity, RLS, storage and application consistency, and obtain sign-off before cutover.

## Weekly acquisition review

Use [the sitemap](https://brightgroup-tau.vercel.app/sitemap.xml) with the verified production URL-prefix property. Check indexed pages, impressions and queries weekly. Count public page views, genuine enquiries received and bank-verified orders separately by product. Report enquiry-to-paid conversion for the same cohort. Leave it blank when there are no enquiries. Do not publish visitor totals, request fabricated reviews or include personal information in campaign tags.

| Channel | Demo and tagged destination |
| --- | --- |
| Instagram | Show a shopkeeper searching for an SKU, applying a discount and finishing checkout with fictional items. [Try Bright Billing](https://brightgroup-tau.vercel.app/brightbilling?utm_source=instagram&utm_medium=organic_social&utm_campaign=first_sale) |
| YouTube | Show a fictional repair ticket moving from open to assigned to resolved. Explain who can read team notes. [Explore Bright Desk](https://brightgroup-tau.vercel.app/brightdesk?utm_source=youtube&utm_medium=organic_social&utm_campaign=repair_desk) |

Use platform-side campaign reporting when public analytics discards query strings. Request honest feedback after support is complete, with consent. Confirm the business profile is eligible and the company details are accurate before submitting it.
