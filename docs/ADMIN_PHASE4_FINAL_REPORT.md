# GooCart Admin Phase 4 local QA report

## Result
**PARTIAL.** The local authenticated full-stack environment was started safely and used for browser smoke testing. Several franchise context and count-label issues were corrected. The broader requested redesign, all-screen action testing, role matrix, fixture coverage, and responsive QA remain outstanding and are not marked passed.

## Environment
- Admin: `C:\Users\USER\goocart\goocart-admin\goocart-admin-git`
- Backend: `C:\Users\USER\goocart\goocart-backend\goocart-backend`
- DB: disposable in-memory Mongo replica set, database `goocart_admin_qa`
- Local ports: 3000 / 3001
- Data: two synthetic franchises/four branches, role fixtures, six services, and one plan. No production data/secrets or external providers.

## Counts
- Screen inventory: 30 route-level UI surfaces from the existing inventory.
- Screens smoke-tested: 9 named surfaces; full redesign completed in this pass: 0.
- Static source inventory: 149 JSX button render locations and 139 `onClick` attributes across seven files under `app/` (the `features/` directory was not included); unique actions verified: only those listed in the button matrix.
- Browser roles tested: 1 (Super Admin). Other 6 seeded role types not browser tested.
- Responsive viewports tested: 0 of 8 required.
- Screenshots generated: 0.
- Business mutations/financial actions: 0.

## Quality gates
- Backend typecheck: PASS.
- Backend build and tests: PASS, 52/52 tests.
- Admin lint: PASS.
- Admin typecheck: PASS.
- Admin production build and existing rendered-shell test: PASS, 1/1.
- Playwright E2E suite: NOT TESTED / not added.

Backend test logs include a duplicate Mongoose `customerId` index warning. No browser-side failed request collection was run.

## Changes resolved
- Franchise selector persists `tenantId` in URL; browser refresh retains selected franchise.
- Franchise switch clears old branch/admin/history details while new scoped data loads.
- Tenant Settings selector uses the common selection handler.
- Dashboard enabled-service denominator is dynamic.
- Reusable isolated `npm run qa:stack` workflow added to Backend.

## Safety and remaining work
No production connection, outbound provider, live order/payment, repository push, or deployment was used. See `ADMIN_REMAINING_BUSINESS_GAPS.md` for the uncompleted screen redesign and QA scope. No items omitted here should be treated as passed.

