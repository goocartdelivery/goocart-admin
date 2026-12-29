# Verification

## Automated checks

- Admin TypeScript: `npx tsc --noEmit --incremental false` — passed.
- Backend TypeScript: `npm run typecheck` — passed during audit.

## Required authenticated browser checks

1. Sign in as Super Admin and open Ratings & Reviews; confirm list and Analytics load.
2. Open a product in Catalog; confirm rating/count, low-rating state, filters and View reviews navigation.
3. Open a pending review, approve it, reload Catalog and confirm the backend recalculated product rating.
4. Reject, hide and restore separate test reviews with a reason; verify status after refresh.
5. Sign in as Franchise Admin and Branch Admin; confirm only assigned navigation and scoped records appear.
6. Confirm unavailable subject tabs state the missing backend contract rather than displaying fake rows.

No push or production deployment was performed.
