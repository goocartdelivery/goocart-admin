# GooCart Admin V05 Master Upgrade Tracker

This tracker records evidence from the repository audit and the Phase 1 cleanup. A checkpoint is not marked verified unless a test or production-safe observation supports it.

| Phase | Checkpoints | Status | Evidence / next step |
|---|---:|---|---|
| Foundation and stability | 1–10 | PARTIAL | Lint, TypeScript and isolated production build now pass; API JSON error guard exists. Default `.next` can still be locked by a local process. Shared grid/drawer/dialog primitives and session-expiry recovery remain. |
| Multi-franchise and permissions | 11–25 | PARTIAL | Role-aware navigation, tenant/branch selector and backend API integrations exist. Stale branch scope is now cleared and validated on franchise changes; full request cancellation, action-level permissions and browser isolation tests remain. |
| Operational modules | 26–45 | IMPLEMENTED BUT UNVERIFIED | Catalog, vendors, customers, partners, orders, rides, parcels, support and assignment controls exist. Disposable fixtures and persistent CRUD/E2E tests are required. |
| Dynamic customer application control | 46–60 | PARTIAL | Banners, previews and ordering exist. Backend-backed screen schema, draft/publish/schedule/restore and customer-app synchronization contracts are missing. |
| Fresh365 | 61–75 | PARTIAL | Plans, rules, subscriptions, selections, deliveries and slots are wired. Procurement, packing/QR, handover, refunds and reconciliation are backend-dependent. |
| Finance and automation | 76–90 | PARTIAL | Finance, pricing, campaign and settlement surfaces exist. Payment reconciliation, refunds, revenue sharing, budgets and complete ledger/export evidence remain. |
| Automated verification | 91–100 | BLOCKED | Rendered HTML test exists; full Playwright role/CRUD/responsive suite and isolated fixtures are missing. |

## Current verified checks

- `npm run lint` — PASS.
- `npm run typecheck -- --incremental false` — PASS.
- `NEXT_DIST_DIR=.next-build npm run build` — PASS.
- `NEXT_DIST_DIR=.next-build npm test` — PASS (1 rendered shell/role test).
- Shared API client hardening — COMPLETE locally; invalid HTML and malformed JSON responses now produce readable errors across the main Admin feature modules.
- Production Admin root — HTTP 200 HTML.
- Production backend health — HTTP 200 JSON with MongoDB connected.
- Protected Admin endpoints without a session — HTTP 401 JSON.
- Authenticated manual production flow — NOT VERIFIED in this session because browser-tab access and production DNS were unavailable.

## Release blockers

1. Create isolated test tenants and role fixtures.
2. Add Playwright coverage for every module and CRUD action.
3. Fix the Windows build workspace/file-lock issue and run a clean production build.
4. Replace legacy effect suppressions with a shared state/scope architecture.
5. Confirm backend contracts for homepage versioning, Fresh365 fulfillment and finance workflows.

## Related evidence

- [Full Admin audit](./ADMIN_FULL_AUDIT.md)
- [Screen audit](./ADMIN_SCREEN_AUDIT.md)
- [Feature gaps](./ADMIN_FEATURE_GAP_ANALYSIS.md)
- [API mapping](./ADMIN_API_MAPPING.md)
- [Permission matrix](./ADMIN_PERMISSION_MATRIX.md)
- [Button/action matrix](./ADMIN_BUTTON_TEST_MATRIX.md)
