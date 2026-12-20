# Remaining Admin business gaps

1. Complete redesign and browser QA of all 30 inventory surfaces; Phase 4 focused on local environment and smoke checks, not redesign coverage.
2. Seed disposable schemas for vendors, grocery/vegetable/meat stores, delivery/riders, products/variants/inventory, customers, orders by status, payment/settlement, notifications, tickets, banners, and supported offers.
3. Exercise persistent create/edit/delete and errors with disposable records; test assignment, approval, publishing, exports, and file upload using isolated adapters.
4. Browser-verify all seven supported role fixtures, including tenant/branch isolation and restricted actions.
5. Add Playwright E2E workflows and record API calls, expected outcomes, visual feedback, and persisted state.
6. Run the required eight viewport widths/orientations and capture inspected screenshots.
7. Complete unique button/action inventory (static count currently 149 button render sites and 139 click-handler attributes) and report pass/fail/blocked per role and record state.
8. Resolve warning for duplicate Mongoose `customerId` index.
9. Implement/verify scheduled/draft/published homepage versions only where the backend contract exists; no new backend contract was added in this frontend QA pass.

No live deployment or repository push was performed.
