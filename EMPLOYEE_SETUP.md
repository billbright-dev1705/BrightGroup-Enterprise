# Employee access setup
Project: https://iauwbyvjbjgqeguglhkl.supabase.co
1. Disable public signup in Supabase Auth. Create the owner user contact.brightgroup@gmail.com with a strong password in Auth > Users and confirm email. Run the migration to bootstrap the admin profile.
2. Deploy create-employee Edge Function with JWT verification enabled. Set ENTERPRISE_ORIGIN to exact HTTPS portal origin (no trailing slash). Keep service role key server-side.
3. Set the project's publishable (or anon) key in enterprise-config.js; never put a service-role key in browser code.
4. Sign in as admin (username admin), add employee and test non-admin denial. Employees use assigned username and password; synthetic email addresses are deliberately non-deliverable, so password recovery requires a future administrator reset workflow. Sessions are per tab and require re-login on expiry. Password change is available; forced first-login rotation is not implemented. Do not use for real data until deployment, authorization and RLS tests pass.
5. The separate AMC demo remains public/local; this account screen alone does not protect the portal or grant access to real records. Add identity-aware hosting and authenticated backend per module before production.
