# GooCart Blueprint Implementation Tracker

This tracker maps `GooCart_Product_Blueprint.docx` to the existing Goocart apps and backend. It is an implementation status record, not a claim that the platform is complete.

## Preservation rule

Keep all existing screens, routes, and supported workflows. Prefer additive changes and backward-compatible API changes. Do not remove or disable an existing feature without the owner's explicit approval. If an approved change needs a migration, preserve existing records and provide a reversible migration plan.

## Current coverage

| Blueprint area | Status | Remaining work |
|---|---|---|
| Super Admin and franchise onboarding | Partial | Current Admin supports franchise, plan, branch, administrator and inherited configuration flows. Add zone boundaries, pincode assignment, KYC/agreement records, onboarding approvals and billing/renewal workflows. |
| Tenant configuration and isolation | Partial | Tenant-scoped APIs and inherited settings exist. Complete migration/backfill planning, overlap-safe zone resolution, branch-level effective configuration preview, and production cross-tenant verification. |
| Dynamic customer experience | Partial | Catalogs, categories, banners and services are API-backed. Add a validated, versioned screen layout registry, targeting, draft/preview/approval/scheduling, last-known-good cache and rollback across clients. |
| Food, grocery, vegetables and meat | Partial | Existing order and catalog flows remain. Complete stock movement/reservation coverage, expiry, substitutions, delivery slots, weight adjustment consent, scheduled orders and service-specific exception/refund flows. |
| Taxi, parcel and dispatch | Partial | Fare, assignment and tracking foundations exist. Complete zone/vehicle constraints, timeout and retry orchestration, pickup/drop proof, parcel returns, safety and service lifecycle edge cases. |
| Offers and campaigns | Partial | Coupons and banner offers exist. Add scoped eligibility, stacking, budgets, atomic redemption reservation, segment targeting, cashback/loyalty/referrals, campaign approval and allocation-aware refunds. |
| Payments, accounting and settlements | Partial | Vendor payout recording exists. Add verified gateway webhooks, double-entry ledgers, wallets where compliant, refunds/chargebacks, partner/franchise settlements, reconciliation and maker-checker controls. Transfers require provider credentials and sandbox accounts. |
| Vendor app | Partial | Existing order, menu, account and settlement screens remain. Complete inventory ledger, catalog variants, pricing/offer permissions, payout reconciliation, reviews, staff and reports. |
| Partner app | Partial | Existing job, location and account flows remain. Complete shifts, eligibility, cash ledger, incentives, settlement, proof of delivery, SOS and support. Push requires a rebuilt app and valid push configuration. |
| Support and governance | Partial | Support, roles, permissions and audit foundations exist. Complete disputes, refund approvals, MFA, custom permission controls, audit exploration, privacy controls and data export scoping. |
| Reporting and growth | Partial | Current reports are limited. Add multi-dimensional analytics, retention/conversion, sponsored listings, membership, referrals, subscriptions, surveys and franchise targets. |
| Launch readiness | Incomplete | Execute service E2E and exception checks, payment/reconciliation checks, tenant-isolation checks, backup restore, load checks, and record owner sign-off before activating franchise traffic. |

## Active additive work

- Vegetable product quantity options now carry their own unit and price from Admin through the backend into customer product details, banner offers, cart and server-priced checkout. Existing products without options continue using their existing base price.
- Admin now exposes edit/delete controls for product-derived subcategories. Deleting a subcategory moves its products to Uncategorized.
- Franchise overview provides direct next steps for adding a branch and creating a franchise administrator.

## External dependencies and limits

Some blueprint items need owner-provided payment/KYC/messaging/map provider accounts, regulatory approval, production-like test data, and a MongoDB integration-test environment. Code changes alone cannot verify provider settlement or legal/regulatory readiness. Do not mark these complete until their integrations are configured and verified.

## Completion standard

Mark an area complete only after the backend enforces the rule, every relevant client renders and submits it correctly, existing data remains compatible, failure paths are handled, and the relevant end-to-end checks pass. Keep a record of unresolved defects and external dependencies.
