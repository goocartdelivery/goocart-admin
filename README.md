# Goocart Admin

Next.js operations console for the Goocart platform. Customer, vendor, and delivery partner accounts use the mobile apps instead.

## Prerequisites

- Node.js `>=22.13.0`
- Running Goocart API (`goocart-server`) reachable at `GOOCART_API_URL`

## Setup

```bash
npm ci
cp .env.example .env.local
# set GOOCART_API_URL if the API is not on http://localhost:3001
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). In production, the admin console is served at the root of its dedicated hostname (for example, `https://admin.example.com/`).

## API proxy

All browser calls to `/api/*` are forwarded to the backend by `app/api/[...path]/route.ts`. Set `GOOCART_API_URL` to the deployed API origin in production (never a localhost URL on Vercel).

This keeps admin cookies same-origin and avoids CORS for the console.

## Deploy

- Host as a Next.js app (e.g. Vercel). Framework preset: Next.js (`vercel.json`).
- Required env: `GOOCART_API_URL=https://api.your-domain.com`

## Related repos

- `goocart-server` — Express + MongoDB API
- `goocart-customer` — Customer Expo app
- `goocart-vendor` — Vendor Expo app
- `goocart-partner` — Delivery partner Expo app
