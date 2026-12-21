# Bright Billing merchant access

Merchants sign in through Supabase Auth at /billingsys/email or /billingsys. They can register at /billingsys/create. Keep the administrator entry point private. An operator must be allowlisted and use an email link. No merchant session grants operator access. Keep the operator callback in the redirect list.

## Production setup

- Apply the billing migrations in order to the intended database. Only the server can call billingsys_enroll. It creates a merchant membership after the server verifies the Supabase identity. Existing disabled memberships and roles are preserved.
- Set BILLINGSYS_SUPABASE_SECRET only in the production environment. BILLINGSYS_SUPABASE_PUBLISHABLE is optional and must belong to the same project. Keep production keys out of previews. BILLINGSYS_ORIGIN defaults to https://brightgroup-tau.vercel.app and must match the exact site origin without a trailing slash.
- Enable email signup and confirmation. Configure SMTP for public delivery. Add the exact production origin followed by /billingsys/email as an allowed redirect. Google sign-in uses the Supabase provider and its own registered Google callback. The browser must return with the same short-lived PKCE cookie. No access token is persisted in local storage.
- Each new merchant gets an empty shop keyed to the verified user ID. Existing managed accounts keep their shops. Test accounts use practice records. Employee access remains separate. Any legacy phone-only shop needs a verified manual migration before email access. Never match shops by a user-entered email or phone number.
- To suspend managed login, set BILLINGSYS_EMAIL_DISABLED=true and redeploy. Check the production sender, rate limits and callback settings before reopening.
- Run npm run check, npm test and npm run build. The optional tests/merchant.cjs uses Chrome and Playwright with mocked account endpoints. It cannot verify live mail delivery or consent.
- /admin/preview uses fictional in-memory data. Reloading clears it. Account pages and private records are excluded from page analytics.
