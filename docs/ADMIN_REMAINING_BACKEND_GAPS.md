# Remaining Backend and app dependencies for Admin

This phase uses existing APIs only. It does not create Backend or mobile app changes.

## Current Admin API dependencies

- Admin session and role information through existing auth/session routes and `/api/goocart` proxy.
- Tenant list and branch details through `/api/v1/tenants` and `/api/v1/tenants/:tenantId`; current branch selection UI exists in some create/configuration forms, not as a global shell context.
- Existing tenant/branch CRUD and serviceability routes; see `docs/second-pass/BACKEND_ADMIN_API_CONTRACTS.md` in the Backend checkout.
- Existing Admin APIs for catalog, restaurant/vendor, orders, partners, finance, banners, coupons and notification campaigns.

## Gaps blocking complete dynamic Admin behavior

1. A shell-wide franchise/branch context contract is not present in this Admin pass. A selector cannot safely claim that every API and cached screen is scoped or refreshed by changing its value. Implementing it needs an agreed API/session scope mechanism and an API-by-API verification plan.
2. Backend does not persist homepage draft/published versions, scheduled publication, audience/branch targeting, version history or restore. Banner preview is client-side and reorder saves the existing sort order.
3. Campaign or push delivery outcomes depend on Backend push/API behavior and the Customer app’s permission/token/image/deep-link support. Admin source cannot prove device delivery.
4. Finance, refunds, payout and commission displays require API values and test-ledger fixtures. No Admin visual/test data was fabricated.
5. Role-based sidebar hiding is not authorization. Backend must enforce franchise/branch isolation for every read and mutation.
6. Local browser testing requires a reachable local Backend on port 3001 and a disposable database. That prerequisite was unavailable in this session.

Do not label client-only preview or a saved banner sort order as publish/schedule/version-restore support.
