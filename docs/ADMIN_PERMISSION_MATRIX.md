# Admin permission matrix

Updated 2026-12-13. Client menus are presentation only. The backend checks authenticated roles and tenant assignments for every API operation.

| Capability | Super Admin | Franchise Admin | Branch Admin |
|---|---:|---:|---:|
| View all franchises | Yes | Assigned franchise only | Assigned franchise summary only |
| Create franchise | Yes | No | No |
| Change franchise lifecycle | Yes | No | No |
| Update own franchise name/services/location | Yes | Yes | No |
| Change subscription plan | Yes | No | No |
| Create/manage branches | Yes | Yes, within franchise | No |
| Create franchise/branch administrators | Yes | No | No |
| View tenant administrator list | Yes | Assigned franchise | Hidden by this UI |
| Edit franchise configuration | Yes | Assigned franchise | No; read-only view is not exposed |
| Read/rollback tenant configuration history | Yes | Assigned franchise | Hidden by this UI |
| Edit global configuration | Yes | No | No |
| Manage ordinary admin operations | According to backend admin role | According to backend tenant scope | According to backend branch scope |

Franchise creation requires an active plan. Branch Admin assignments are validated by the backend against branches belonging to the tenant. A temporary password is never displayed after submission; operators should deliver it securely out of band and require the first-login change enforced by the backend.
