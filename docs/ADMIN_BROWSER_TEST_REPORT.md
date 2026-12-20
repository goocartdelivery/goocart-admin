# Admin browser test report

**Environment:** local Admin `127.0.0.1:3000`, local Backend `127.0.0.1:3001`, disposable in-memory Mongo replica set, synthetic tenant data only. No production API, database, provider, payment, SMS, email, push, or cloud storage was used.

**Login:** PASS for local Super Admin. Authenticated sidebar displayed Super Admin navigation.

**Browser checks:** Dashboard loaded with 8 of 8 enabled service entries. Franchise list showed two synthetic franchises. Switching via card changed the URL and franchise detail; after asynchronous loading, branch and admin counts matched the selected franchise. Refresh preserved selected tenant. Branch list/editor and coverage form loaded. Catalog and Coupons displayed empty backend data states. Coupon creation form opened and was cancelled. Plan form/list and platform defaults/history loaded. Campaign editor loaded; no registered tokens meant sends were correctly disabled.

**Fixes:** query-backed franchise selection and clearing of stale scoped detail; Tenant Settings selector uses shared selection handler; dashboard denominator no longer hard-codes seven.

**Limits:** browser-tested nine screen surfaces at smoke level, not all 30 inventory surfaces. No CRUD mutation or business transaction was run. No automated Playwright suite was added. No browser console/API failure capture was performed, so API failure assessment is limited to visible requests and Backend logs for the smoke path.
