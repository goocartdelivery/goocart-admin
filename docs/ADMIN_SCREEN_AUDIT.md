# Admin screen audit

Updated 2026-12-13. This review covers the Admin Panel repository only. It records the existing single-page console and its current API-backed surfaces; it is not an audit of the production website's historical behavior.

## Existing console

The app renders one authenticated Next.js page. `Admin` selects a screen in client state, so the sidebar sections are not independently addressable URL routes. Existing operational areas were retained.

| Screen | Existing capability | API family |
|---|---|---|
| Dashboard | Order and job KPIs, live operational list | `/api/goocart` |
| Live Orders / Live Operations | Current work and state transitions | `/api/goocart`, `/api/v1/admin` |
| Orders | Order list, detail, pagination and controlled actions | `/api/goocart`, `/api/v1/admin` |
| Rides / Parcels | Service jobs and partner assignment | `/api/v1/admin` |
| Vendors | Vendor directory, approvals, details and store operations | `/api/v1/admin` |
| Delivery Partners | Partner directory and status/verification workflows | `/api/v1/admin` |
| Telecallers | Telecaller accounts and access reset/removal | `/api/v1/admin` |
| Customers | Customer directory and profile/order views | `/api/v1/admin` |
| Catalog | Product/category operations, service-specific catalog | `/api/v1/admin` |
| Banners | Customer homepage banners | `/api/v1/admin` |
| Discounts & Pricing | Existing coupons, restaurant pricing, bike-taxi and parcel rates | `/api/v1/admin` |
| Automation | Vendor acceptance and partner dispatch settings | `/api/v1/admin` |
| Finance | Existing finance summary surface | `/api/v1/admin` |
| Support | Support ticket operations | `/api/v1/admin` |
| Reports | Existing service/order summary | `/api/goocart` |
| Settings | Existing service switches | `/api/goocart` |

## Added franchise administration screens

- Franchises: searchable directory, onboarding form, lifecycle status, plan, location, enabled services, branch/admin counts, onboarding progress and franchise details.
- Franchise Applications: pending franchise queue using the backend's `PENDING` lifecycle status; activation is controlled through the franchise status action.
- Franchise Branches: branch list, add branch, activate/deactivate branch and franchise selection when the caller has access to multiple franchises.
- Tenant Settings: franchise details, enabled services, inherited configuration overrides and configuration history/rollback.
- Subscription Plans: create, edit, activate and deactivate plans, including supported service entitlements and limits.
- Platform Configuration: global defaults, version history and rollback for Super Admin.

## Interaction and security review

- Forms show loading, error, success, empty and confirmation states where applicable.
- UI menu visibility follows the authenticated role. Backend authorization remains authoritative; the client never treats a selected tenant ID as permission.
- Branch Admin sees only branch management and does not receive the tenant-wide administrator or configuration-history requests from this console.
- Existing operational screens remain present. This audit does not assert that every existing module has complete CRUD, export, bulk actions or audit history.
