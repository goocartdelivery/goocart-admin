# Admin API mapping

Updated 2026-12-13. All requests use the same-origin `/api` proxy, which forwards cookies to `GOOCART_API_URL`. The backend remains responsible for authentication, tenant access and validation.

## Franchise administration

| Screen/action | Method and backend path | Notes |
|---|---|---|
| List franchises | `GET /api/v1/tenants/` | Super Admin sees platform tenants; tenant roles are scoped by backend identity. |
| Create franchise | `POST /api/v1/tenants/` | Super Admin only; requires unique tenant ID, active plan and compatible services. |
| Read franchise and branches | `GET /api/v1/tenants/:tenantId` | Backend restricts tenant and branch scope. |
| Update franchise / lifecycle | `PATCH /api/v1/tenants/:tenantId` | Backend permits only authorized fields by role. |
| List/create subscription plan | `GET/POST /api/v1/tenants/plans` | Only Super Admin can create. |
| Update subscription plan | `PATCH /api/v1/tenants/plans/:planId` | Supported fields are name, active, services, features, price and limits. |
| Create branch | `POST /api/v1/tenants/:tenantId/branches` | Name and city required; plan limit enforced. |
| Update branch/status/config | `PATCH /api/v1/tenants/:tenantId/branches/:branchId` | Active/inactive lifecycle supported. |
| List/provision tenant admins | `GET/POST /api/v1/tenants/:tenantId/admins` | Provisioning is Super Admin only; temporary password is 12+ characters. |
| Read/update inherited tenant config | `GET/PATCH /api/v1/tenants/:tenantId/config` | Update creates a version and emits configuration events. |
| Read/rollback config history | `GET/POST /api/v1/tenants/:tenantId/config/history` and `/config/rollback` | Rollback creates a new version; branch admins cannot roll back. |
| Read/update global config | `GET/PATCH /api/v1/tenants/global-config` | Super Admin only; optimistic version check. |
| Read/rollback global history | `GET /api/v1/tenants/global-config/history`, `POST /api/v1/tenants/global-config/rollback` | Super Admin only. |

## Existing operations

The existing screens continue using `/api/goocart` and `/api/v1/admin/*` through the same proxy. See backend `docs/API_DOCUMENTATION.md` for the current route inventory. The backend source remains authoritative where the documentation is incomplete.

## Synchronization

Tenant/global configuration writes increment versions and emit backend update events. The admin UI displays the resulting version/history. Client apps must fetch the public configuration API or subscribe to their supported event channel to observe changes; this UI does not claim to implement mobile synchronization.
