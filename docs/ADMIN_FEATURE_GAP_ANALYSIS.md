# Admin feature gap analysis

Updated 2026-12-13. Scope: this Admin Panel repository and the currently deployed backend API contracts documented in the sibling backend repository.

## Delivered in this update

- Added role-aware franchise, branch, plan and global-configuration sections.
- Added franchise onboarding using the backend tenant creation endpoint; the backend seeds inherited defaults and validates plan/service compatibility.
- Added tenant lifecycle, service entitlement, plan and location updates.
- Added branch creation and activation/deactivation, administrator provisioning with branch assignment and first-login password reset, tenant configuration editing, history and rollback.
- Added subscription plan CRUD supported by the backend, including plan lifecycle, services, pricing, limits and features.
- Added global configuration version editing and rollback.
- Added progress/status UI while retaining the existing admin operations modules.

## Not available in the deployed backend contract

These are not represented as working controls because the corresponding API operations are absent or incomplete:

- Franchise application submission/review records, agreements and document management. The UI uses `PENDING` tenants as the available approval queue.
- Franchise administrator edit/revoke and a configurable custom role/permission editor.
- Subscription invoices, billing collection, renewals, settlements and franchise revenue sharing.
- Franchise performance analytics and dedicated tenant audit-log query.
- Full city CRUD/configuration, per-branch resolved-configuration preview, vendor config editor and branch/city-scoped history UI.
- Rule-based offer engine and complete finance workflows (payment verification, wallets, refunds, settlements and ledgers).
- Screen-by-screen permission controls and complete export/import/bulk CRUD for every existing module.
- A generated OpenAPI contract and end-to-end browser tests for every admin workflow.

## Release limits

The backend's own progress report identifies offer, finance, migration and production-scale tenant isolation work as unfinished. The UI changes in this repository cannot supply those backend guarantees. Tenant and role checks must remain enforced server-side before production franchise traffic is enabled.
