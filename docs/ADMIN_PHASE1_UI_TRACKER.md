# GooCart Admin Phase 1 UI tracker

Updated: 2026-12-20 (Asia/Kolkata)  
Checkout: `C:/Users/USER/goocart/goocart-admin/goocart-admin-git` at the preserved `main` base `fe89c4e`. No commit, push, or deployment was made.

Statuses: **PASS** means the stated local check passed; **PARTIAL** means some implementation exists but behavior or coverage is incomplete; **BLOCKED** means an external prerequisite stopped verification; **NOT STARTED** means the redesign or verification was not done.

| ID | Checkpoint | Status | Evidence | Remaining |
|---|---|---|---|---|
| A01 | Lint, build, typecheck, navigation foundation | PASS (code checks) / PARTIAL (browser) | `npm run lint`, `npm run typecheck`, and `npm test` pass. Navigation is grouped, collapsible, mobile-drawer based, and URL-backed. | Browser navigation/back/refresh still needs a running isolated API/session. |
| A02 | Authentication and session | PARTIAL | Existing sign-in, signup, forced-password-change and logout flows preserved. | Browser session expiry, password change and logout not exercised. |
| A03 | Role-based sidebar and permissions | PARTIAL | Existing role-scoped `adminNav` and `tenantNav` filters preserved and grouped. | Role matrix and server authorization are not browser-verified. |
| A04 | Super Admin dashboard | PARTIAL | Existing dashboard and metrics retained under shared shell. | Aggregates and visuals not checked against synthetic API data. |
| A05 | Franchise onboarding | PARTIAL | Existing `FranchiseConsole` and create/edit flows retained. | Multi-step form redesign and end-to-end create/review are open. |
| A06 | Franchise Admin dashboard | PARTIAL | Existing role route retained. | Isolated role session unavailable. |
| A07 | Branch management | PARTIAL | Previously added branch editor remains intact; global shell styles now apply. | No browser interaction or visual check. |
| A08 | Zones, polygons, pincodes | PARTIAL | Existing editor and Backend contract retained. | Touch, keyboard, polygon and resolver interactions untested. |
| A09 | Plans and renewals | PARTIAL | Existing plan controls retained. | Renewal lifecycle and browser coverage open. |
| A10 | Dynamic services | PARTIAL | Existing service controls retained. | Service-dependent modules and persistence untested. |
| A11 | Staff and permissions | PARTIAL | Existing vendor team/telecaller controls retained. | Full permission matrix open. |
| A12 | Vendors and documents | PARTIAL | Vendor creation/edit/menu/team screens retained. | Document/KYC workflows and responsive detail behavior unverified. |
| A13 | Catalog and inventory | PARTIAL | Catalog/category/product screens retained. | Filters, CRUD, inventory and deletion flows untested. |
| A14 | Customer management | PARTIAL | Existing customer list/detail controls retained. | Search/filter/detail actions not browser-tested. |
| A15 | Live orders | PARTIAL | Existing live-order/detail actions retained. | Assignment, reassignment, OTP and status actions not browser-tested. |
| A16 | Delivery and dispatch | PARTIAL | Partner management and order assignment retained. | Capacity, reassignment and live dispatch flows open. |
| A17 | Bike taxi and parcel | PARTIAL | Existing ride/parcel operations retained. | Lifecycle actions and partner availability not browser-tested. |
| A18 | Offers and coupons | PARTIAL | Coupons Studio and offer screens retained; image handling and form lint fixes applied. | Create/edit/pause/delete persistence untested. |
| A19 | Pricing and charges | PARTIAL | Existing pricing screens retained. | Validation, save and backend roundtrip untested. |
| A20 | Payments and refunds | PARTIAL | Existing finance controls retained. | No provider sandbox or refund test was run. |
| A21 | Commissions and settlements | PARTIAL | Existing vendor/partner settlement panels retained. | No payout action or reconciliation test was run. |
| A22 | Homepage and banners | PARTIAL | Existing banner reorder/preview and offer editor retained. | Draft/publish/scheduling/targeting/version restore require Backend/mobile support. |
| A23 | Notifications, support, complaints | PARTIAL | Existing campaign and support screens retained. | Send and delivery results were not exercised. |
| A24 | Reports, settings and audit | PARTIAL | Existing reports/settings retained. | Exports, audit and settings persistence not browser-tested. |
| A25 | Screen, button and permission testing | BLOCKED | Browser opened local Admin; app displayed the API startup error at `http://localhost:3001`. | Start an isolated Backend and synthetic accounts, then test the listed screens, viewports, controls and roles. |

The shared UI work in this pass is not a claim that every screen was redesigned or tested. See `ADMIN_SCREEN_REDESIGN_REPORT.md`, `ADMIN_BROWSER_TEST_REPORT.md` and `ADMIN_RESPONSIVE_REPORT.md` for evidence and limits.
