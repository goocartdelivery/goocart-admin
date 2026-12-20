# Admin screen redesign report

## Changes made

- Preserved the source checkout and moved work into the permanent Git checkout described in `ADMIN_GIT_RECONCILIATION.md`.
- Added `features/shell/admin-shell.tsx`, used by Admin and Telecaller pages. Navigation is grouped by business area, still filtered by the existing role logic, supports collapse/expand and remembers the preference, and uses a mobile drawer instead of compressing 21 links into a bottom bar.
- Added URL-backed `?page=` navigation with `pushState` and `popstate`; direct refresh of a known permitted page and browser back/forward are supported in code. They were not exercised in the browser because local API startup fails.
- Added `features/admin-components.tsx` with reusable page heading, metric grid, status badge, empty state, section container and table frame. Existing `Kpis`, `Status`, `Empty` and `WorkspacePage` now use these shared components.
- Updated the top bar to show a current-page breadcrumb and signed-in Admin identity rather than a hard-coded city label.
- Expanded the shared visual tokens and responsive grid utilities in `app/globals.css`; retained existing module styles and previous branch/banner work.
- Replaced raw catalog/campaign `<img>` rendering with `next/image` in unoptimized mode so existing remote/data URLs remain supported.
- Fixed effect lifecycle/ref lint failures, coupon update payload typing, and combo product typing. Removed one unreferenced duplicate coupon form; the active coupon workflow remains `AdminCouponsPage`/Coupons Studio.
- No lint rule, TypeScript check, authentication guard, API contract or business permission was disabled.

## Scope and limits

The checkout contains **30 route-level UI surfaces** in source: 21 main Admin navigation entries, six tenant/franchise-only entries, and three authentication/access states (sign-in, sign-up, forced password change). Telecaller reuses two main screens. The common shell/page-header/metric/status/empty-state system is applied where those shared wrappers are used; this pass did **not** complete a bespoke content redesign or feature-file extraction for every route. `app/page.tsx` remains large. No full button, role or browser matrix passed.

The local browser displayed: “Goocart couldn’t start — Could not reach the Goocart API at http://localhost:3001.” No production endpoint or production business data was used. No test user was signed in. Browser screen count redesigned/tested is **0**; source-level redesign foundations do not count as browser-verified screens.

## Verification

- `npm run lint`: PASS, zero errors and warnings.
- `npm run typecheck`: PASS.
- `npm test`: PASS; production Next build completed and the existing rendered-shell test passed 1/1.
- Browser review: BLOCKED at startup by missing isolated Backend on port 3001; no Admin screen interactions were tested.

Follow-up work: start an isolated Backend with synthetic data/accounts, visually review every screen at all requested viewports, test real supported actions, extract business feature modules from `app/page.tsx`, and finish the missing UI components listed in `ADMIN_UI_COMPONENT_INVENTORY.md`.

## Screen-level audit and verification matrix

“Shared UI system” means grouped shell/navigation, common top-bar breadcrumb, design tokens and shared page/metric/status/empty-state components where their wrapper is used. “Existing API” means the current route/service is preserved; it is not proof of successful integration in this run. Desktop/tablet/mobile verification is **NO** for every screen because no isolated API session loaded any Admin route.

| Screen | Original implementation | Changes made | Components used | API integration | Desktop verified | Tablet verified | Mobile verified | Buttons tested | Remaining issues |
|---|---|---|---|---|---|---|---|---:|---|
| Sign in | AuthGate in `app/page.tsx` | Retained; shared auth styles | AuthGate, PasswordField | Existing auth route; blocked | No | No | No | 0 | Session/browser validation |
| Create account | AuthGate toggle | Retained; shared auth styles | AuthGate, PasswordField | Existing signup route; blocked | No | No | No | 0 | Signup and terms/session flow |
| Forced password change | `ForcePasswordChange` | Retained; shared auth styles | PasswordField | Existing password-change route; blocked | No | No | No | 0 | Password and logout flow |
| Dashboard | Admin route | Shared shell, metric wrapper and responsive tokens | AdminShell, MetricGrid | `/api/goocart`; blocked | No | No | No | 0 | Verify totals and cards |
| Live Orders | Admin live order route | Shared navigation/page layout | AdminShell, live-order components | Existing live-order Admin API; blocked | No | No | No | 0 | Search, assign, status actions |
| Live Operations | Admin route | Shared shell/page layout | AdminShell, OrdersTable, Pager | Existing order API; blocked | No | No | No | 0 | Interventions and updates |
| Orders | Admin order list | Shared shell/page layout | AdminShell, AdminOrdersPage, Pager | Existing order API; blocked | No | No | No | 0 | Filters, detail, pagination |
| Rides | Ride route | Shared shell/page layout | AdminShell, ServiceOrdersTable | Existing service-order API; blocked | No | No | No | 0 | Rider availability and assignment |
| Parcels | Parcel route | Shared shell/page layout | AdminShell, ServiceOrdersTable | Existing service-order API; blocked | No | No | No | 0 | Assignment and lifecycle |
| Vendors | Vendor directory/forms | Shared shell; module retained | AdminVendors, Create/EditVendorForm, VendorMenuGrid | Existing restaurant/vendor APIs; blocked | No | No | No | 0 | KYC, search and full lifecycle |
| Delivery Partners | Partner directory/forms | Shared shell; module retained | AdminPartners, Create/EditPartnerForm | Existing partner/settlement APIs; blocked | No | No | No | 0 | Capacity, approval and settlement |
| Telecallers | Staff directory/forms | Shared shell; role filtering preserved | AdminTelecallers, AdminShell | Existing telecaller API; blocked | No | No | No | 0 | Permission and account actions |
| Customers | Customer directory | Shared shell/page layout | AdminCustomers, shared Status | Existing customer API; blocked | No | No | No | 0 | Search, filters and detail |
| Catalog | Categories/products/inventory | Shared shell; existing filters and product flows retained | AdminCatalog, image upload, shared states | Existing catalog APIs; blocked | No | No | No | 0 | CRUD, filter and inventory regression |
| Combo Offers | Combo offer editor/list | Shared shell; existing offer editor retained | AdminComboOffers, ComboOfferForm | Existing combo/product APIs; blocked | No | No | No | 0 | Offer persistence and validation |
| Banners | Banner editor/list | Shared shell; existing reorder and preview retained | AdminBanners, BannerForm | Existing banner API; blocked | No | No | No | 0 | Reorder save and preview checks |
| Coupons | Coupon studio | Shared shell; active studio retained; coupon PATCH typing corrected | AdminCouponsPage, CouponsStudio | Existing coupons API; blocked | No | No | No | 0 | Create/edit/pause/delete |
| Promotional Notifications | Campaign form/history | Shared shell styles; Next Image used | PromotionalNotifications | Existing campaign APIs; blocked | No | No | No | 0 | Schedule/send/pause and outcomes |
| Discounts & Pricing | Pricing settings | Shared shell/page layout | AdminDiscounts, PricingSettingsPanel, ServicePricingPanel | Existing pricing APIs; blocked | No | No | No | 0 | Validation and round trip |
| Automation | Automation controls | Shared shell/page layout | AdminAutomation | Existing automation API; blocked | No | No | No | 0 | Rule execution/persistence |
| Finance | Finance and settlements | Shared shell; existing payout flow retained | AdminFinance, settlement panels, MetricGrid | Existing finance APIs; blocked | No | No | No | 0 | Ledger values and test payouts |
| Support | Support records | Shared shell/page layout | AdminSupport | Existing support API; blocked | No | No | No | 0 | Ticket actions and filters |
| Reports | Reports | Shared shell/page layout | StatsPage, MetricGrid | Existing report/order data; blocked | No | No | No | 0 | Export and date filters |
| Settings | Platform settings | Shared shell/page layout | AdminSettings | Existing settings API; blocked | No | No | No | 0 | Sections and save/persistence |
| Franchises | Franchise console | Shared shell and role grouping | FranchiseConsole | Existing tenant API; blocked | No | No | No | 0 | Onboarding and detail actions |
| Franchise Applications | Application console | Shared shell and role grouping | FranchiseConsole | Existing tenant API; blocked | No | No | No | 0 | Review/approve/reject |
| Subscription Plans | Plans console | Shared shell and role grouping | FranchiseConsole, PlansScreen | Existing tenant API; blocked | No | No | No | 0 | Renewal and billing lifecycle |
| Platform Configuration | Franchise/platform config | Shared shell and role grouping | FranchiseConsole, TenantDetails | Existing tenant config API; blocked | No | No | No | 0 | Effective/inherited values |
| Franchise Branches | Branch management | Existing branch editor preserved; shared shell | FranchiseConsole, BranchManagement, PolygonEditor | Existing branch/serviceability APIs; blocked | No | No | No | 0 | Coverage, polygons and role scope |
| Tenant Settings | Tenant settings | Shared shell and role grouping | FranchiseConsole, TenantDetails | Existing tenant config API; blocked | No | No | No | 0 | Save/history/restore verification |

Totals: **30 route-level surfaces discovered; 0 Admin surfaces browser-verified; 0 buttons tested; 0 passed and 0 failed interactions.** The API blocker is detailed in `ADMIN_BROWSER_TEST_REPORT.md`.
