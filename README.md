# Bright Group Enterprise
SharePoint-inspired responsive internal workspace prototype. BrightDesk AMC is a browser-local demo; CRM, Invoice, Billing, HRMS and Documents are planned. No sample company records are bundled. Use fictional data only.

## Preview
Serve repository root with a local static server, e.g. python3 -m http.server 8080. Open localhost:8080. GitHub Pages can preview the UI but does not enforce custom HTTP headers. Do not use it as an employee access boundary.

## Hosting and security
Vercel configuration and Cloudflare Pages/Netlify _headers are included. Verify effective headers on deployed HTTPS responses. The CSP intentionally prohibits remote code and network access until the approved Supabase endpoint and vetted SDK are configured. No live backend or staff authentication is provided. Protect deployment with identity-aware access, then implement invite-only Supabase Auth, role-based RLS, server-side authorization, database ticket numbering and immutable audit history. Never commit service-role keys, customer or employee records. Public repository visibility is not private hosting. Do not enable public signup. Review headers for compatibility before introducing OAuth, embeds or external APIs. 

## Modules
- apps/amc: existing BrightDesk UI and local ticket/technician workflows.
- Root: responsive launcher and search, with planned module cards.
