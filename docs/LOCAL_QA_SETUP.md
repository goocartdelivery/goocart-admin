# Local QA setup

## Repositories
- Admin: `C:\Users\USER\goocart\goocart-admin\goocart-admin-git`
- Backend: `C:\Users\USER\goocart\goocart-backend\goocart-backend`

## Isolation and safety
`npm run qa:stack` in the Backend builds the server, starts a disposable one-node MongoDB replica set in memory, seeds an isolated synthetic database (`goocart_admin_qa`), and launches the Backend on `127.0.0.1:3001`. It refuses to take an occupied port. Provider credentials and outbound email, SMS, payment, push, maps, and cloud-storage integrations are blanked in the child process. No production connection string, secrets, or customer data are copied. Press Ctrl+C in that terminal to stop the local Backend and memory database.

The Admin uses its existing `GOOCART_API_URL` proxy to reach that local Backend. Synthetic records are marked as QA fixtures; use only local QA credentials printed at startup and never commit them.

## Seeded scope and limitations
The harness seeds two franchises, four branches, supported tenant admin roles, six service types, and a subscription plan. Other fixtures requested by the Phase 4 prompt (vendors, products, inventory, customers, orders, payments/settlements, banners, campaigns, tickets, and operational drivers) are not yet seeded. Do not treat empty screens as verification of populated business flows.
