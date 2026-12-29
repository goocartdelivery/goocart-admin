# Ratings & Reviews integration

## Implemented

- Added a permission-aware **Ratings & Reviews** sidebar module.
- Added live review listing, status filtering, page navigation, current-page search, detail drawer, photos, report count and moderation reason.
- Added real approve, reject, hide and restore calls through `PATCH /api/v1/admin/reviews/:id/moderation`.
- Added an analytics view backed by `GET /api/v1/admin/reviews/analytics/summary`.
- Added product catalog rating averages, approved review counts, “No ratings yet”, low-rating labels, rating filters/sorting and a View reviews action.
- Negative reviews are not automatically rejected or hidden; moderation remains an explicit Admin action.

## Safety

All reads and writes use the existing authenticated API. Tenant/branch scope is left to the backend enforcement already present on the routes. No data was pushed or deployed.
