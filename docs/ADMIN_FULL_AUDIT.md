# GooCart Admin Full Audit

## Scope

Read-only audit of the `goocart-admin` repository and production-facing Admin/API boundary. No application records were changed by this audit.

## Executive result

The Admin is a single-page Next.js console with role-aware navigation and a broad set of operational screens. The production shell and public API health endpoint respond successfully. Protected Admin endpoints correctly return JSON `401 Unauthorized` without a session.

The Admin is not yet fully end-to-end verified. Most screens are implemented, but browser automation, disposable fixtures, and persistent CRUD tests are missing. The largest functional risk is scope consistency: the shell stores franchise/branch scope in URL/local storage, while every module must independently pass and refresh that scope. Sidebar hiding is presentation only; backend authorization remains the security boundary.

## Classification

### Implemented and verified

- Next.js Admin shell, grouped sidebar, collapse/mobile navigation and page history.
- Admin authentication form with role selection and session/logout calls.
- Franchise, branch, tenant settings, subscription plan and global configuration screens exist.
- Catalog, vendors, customers, orders, rides, parcels, partners, banners, coupons, promotional notifications, Fresh365, finance, support, reports and settings screens exist in `app/page.tsx` and feature modules.
- Same-origin API proxy forwards cookies/authorization to `GOOCART_API_URL`.
- Production Admin root returns HTML 200.
- Production backend `/health` returns JSON 200 with database connected.
- Protected tenant and Admin snapshot endpoints return JSON 401 without authentication.
- Main Admin API loader/login/mutation now guard against HTML/invalid JSON responses and show a readable outage message.
- Scope switching now clears stale branches, validates a branch against the selected franchise, and removes invalid branch scope from the URL and local storage.
- Shared `features/api-client.ts` now normalizes JSON parsing and backend/proxy errors across Admin, tenant, coupon, Fresh365 and campaign requests.

### Implemented but unverified

- Franchise onboarding and lifecycle changes.
- Branch create/edit, service zones, polygon coverage and activation.
- Admin provisioning, first-login password change and role-specific menus.
- Plan CRUD, activation/deactivation and configuration history/rollback.
- Vendor/partner approval, assignment and operational status actions.
- Catalog product/category CRUD, image upload, inventory changes and filters.
- Order status transitions, rider/partner assignment and service-order placement.
- Coupon, banner, campaign, Fresh365 plan and pricing persistence.
- Finance settlement and support-ticket actions.

These require authenticated browser fixtures and disposable data; the repository has no complete Playwright/Cypress suite for them.

### Partially implemented

- Branch scope is available in the shell, but all screens need an API-by-API scope refresh assertion.
- Role-based access hides navigation items, but this is not authorization; server-side denial needs per-role testing.
- Promotional campaign audience counts depend on tenant/branch ownership fields. Existing production customers can belong to another tenant/branch, producing a legitimate zero scoped audience.
- Fresh365 UI exposes plans and operational tabs, while procurement, packing/QR, refunds and full reconciliation remain backend-dependent.
- Homepage/banner controls support client preview and ordering, not a complete draft/publish/schedule/restore homepage version system.
- Empty, loading and error states exist, but consistency differs between modules.

### Missing

- Full browser E2E suite covering all roles, modules, CRUD actions, validation, persistence and tenant isolation.
- Seeded disposable fixture set for all services and record states.
- Complete exports/imports, bulk actions, audit timelines and standardized detail drawers across modules.
- Full homepage versioning and scheduled publishing contract.
- Complete franchise applications/documents, billing/renewals, refunds, ledgers and revenue-sharing workflows.

### Broken or blocked

- The default local production build can be blocked by Windows `EPERM` while Next writes `.next/trace`; the production build now passes with the isolated `NEXT_DIST_DIR=.next-build` setting.
- Before this V05 pass, `npm run lint` failed on six findings. The unused Fresh365 symbols and stale branch-list issue were corrected; the full lint command now passes. Two legacy state-reconciliation effects remain explicitly documented in `app/page.tsx` and should be refactored rather than permanently suppressed.
- `npm test` passes with the clean isolated build directory (`NEXT_DIST_DIR=.next-build`): rendered shell/role split 1/1. The default `.next` output remains vulnerable to the Windows file-lock failure.
- Full authenticated production browser verification was unavailable in this audit session: browser-tab access was unavailable and production DNS resolution was blocked from the test environment. No claim of end-to-end CRUD success is made.

## Test evidence

| Check | Result |
|---|---|
| `npm run lint` | PASS after Phase 1 cleanup |
| `npm run typecheck -- --incremental false` | PASS |
| `NEXT_DIST_DIR=.next-build npm run build` | PASS |
| `npm test` | PASS with `NEXT_DIST_DIR=.next-build` (1/1 rendered shell/role test); default `.next` can be locked |
| Production Admin `/` | PASS: HTTP 200 HTML |
| Production backend `/health` | PASS: HTTP 200 JSON, database connected |
| Protected Admin tenant endpoint without session | PASS: HTTP 401 JSON |
| Protected Admin snapshot endpoint without session | PASS: HTTP 401 JSON |
| Authenticated CRUD/browser scenarios | NOT VERIFIED: requires a logged-in test session and disposable records |

## Required upgrade plan

### P0 — release blockers

1. Add Playwright with seeded test users for Super Admin, Franchise Admin, Branch Admin, Operations, Finance and Marketing roles.
2. Create disposable fixtures for each service, vendor, partner, product, order state, campaign, support ticket and settlement state.
3. Make scope a shared request context and assert that every module includes tenant/branch parameters and refreshes on scope change.
4. Fix the six lint errors and move build output to a clean CI workspace so `.next` file locks cannot hide build failures.
5. Add a production smoke test that signs in, loads the dashboard, changes scope, opens each module and checks JSON responses.

### P1 — consistency and usability

1. Standardize every module as: grid → search/filter → Add/Edit form → Save → success/error → refreshed grid.
2. Extract shared `DataGrid`, `ScopeBar`, `FormDrawer`, `ConfirmDialog`, `EmptyState`, `ErrorState` and `Pagination` components.
3. Add explicit unsaved-change handling, server validation display and retry controls.
4. Add branch-aware audience derivation and a visible explanation when a scoped campaign has zero eligible customers.
5. Add action-level permission checks and disabled-state reasons, not only sidebar filtering.

### P2 — platform completeness

1. Implement backend-backed homepage drafts, publication scheduling, targeting and restore.
2. Complete subscription billing/renewals, refunds, settlements and audit reporting.
3. Finish Fresh365 procurement, packing, QR labels, partner handover and reconciliation.
4. Add exports, bulk operations, audit timelines and record detail drawers.
5. Add accessibility and responsive browser coverage at the required viewport sizes.

## Dependencies and limitations

- The Admin cannot prove backend authorization or device push delivery by itself.
- Customer/vendor/partner app behavior is outside this repository.
- No credentials, customer PII or production records were exposed in this audit.
