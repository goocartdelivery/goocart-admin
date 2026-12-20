# Admin button and action test matrix

Static scan of current Admin `app/` TS/TSX/CSS source found 149 JSX `<button>` render locations and 139 `onClick` attributes across seven files. The scan did not include `features/`. These are source occurrences, not unique business actions or verified interactions.

| Action/screen | Result | Notes |
|---|---|---|
| Sidebar navigation | PASS | Dashboard, Franchises, Catalog, Coupons, Subscription Plans, Platform Configuration, Promotional Notifications opened |
| Franchise card selection | PASS | URL and selected detail changed between seeded franchise records |
| Franchise refresh | PASS | Selected Eluru franchise persisted via `tenantId` query parameter |
| Branch editor open/close | PASS | Editor showed current synthetic values; closed without saving |
| Coupon form open/cancel | PASS | Controls appeared and Cancel returned to empty state; no coupon created |
| Campaign send/schedule | BLOCKED | Disabled with zero active push-token devices; did not submit |
| Branch create/edit save, zones, coverage lookup | NOT TESTED | No data mutations submitted |
| Add/edit/delete vendor/product/order/payment/settlement | NOT TESTED | Needed fixtures absent; no real money movement attempted |
| Approve/reject/assign/reassign/refund/publish/upload/export | NOT TESTED | Not attempted |
| Modal confirmation, search, filters, pagination | PARTIAL | Only screen presence inspected where listed; broad interaction coverage absent |
| Logout and role-specific denials | NOT TESTED | No role matrix browser run |

Do not interpret source counts as click coverage. A complete unique-action inventory and per-role assertion suite remains outstanding.

