# BGOC technology standard — migration phase 1
Approved target: TypeScript, Next.js App Router, React, Tailwind CSS, shadcn/ui (component source), Motion, Node.js/TypeScript REST endpoints, Supabase PostgreSQL + Storage + Realtime, Clerk, React-pdf, Recharts, Vercel, GitHub, Vitest and Playwright.

## Current changes
- BrightBillingSys Next.js root: Tailwind/PostCSS configuration, React state-driven sample POS, reusable button foundation.
- BGOC Workspace Next.js root: typed product registry, product routes, shared layout, pricing display, Clerk sign-in/up and protected account shell.
- Existing static marketing pages and PHP original are preserved. No production hosting setting, database schema, user record or authentication provider changed.
- shadcn/ui, Motion, Supabase client, React-pdf, Recharts, Vitest and Playwright are target dependencies, not installed or operational yet. Add reviewed pinned packages and lockfiles per app after dependency verification.

## Rollout gates
1. Install and lock dependencies; run typecheck, build, audit, component and browser tests.
2. Configure rotated Clerk credentials in protected environment; verify Google, Apple, username/email, no phone sign-in. Preserve legacy BrightDesk login until identity migration is tested.
3. Map Clerk subjects (text identifiers) to organization membership through explicit migration; don't treat them as existing Supabase UUID user IDs. Validate JWT issuer/audience and enforce RLS before exposing business data.
4. Migrate BrightBillingSys landing and POS to React; implement server-side onboarding, atomic billing, demo expiry, receipts and entitlements.
5. Migrate Workspace marketing page and app launcher with route parity; then BrightDesk, CRM, HRMS and other modules.
6. Deploy isolated previews and validate security headers, Clerk CSP, mobile flows and rollback. Promote only after acceptance. Keep https://brightgroup-tau.vercel.app/ as canonical production entry point.

No dependency installation or runtime verification performed in this commit.
