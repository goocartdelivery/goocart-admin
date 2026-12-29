# API integration and contract audit

## Used endpoints

- `GET /api/v1/admin/reviews?page=&limit=&status=&subjectType=` returns `reviews` and `pagination`.
- `PATCH /api/v1/admin/reviews/:id/moderation` accepts `{ status, reason }`, with `PENDING`, `APPROVED`, `REJECTED`, and `HIDDEN`.
- `GET /api/v1/admin/reviews/analytics/summary` returns approved grouped rows containing `subjectType`, `service`, `count`, and `average`.

## Missing capabilities documented instead of mocked

- Server-side text search, report-only filtering, and branch query parameters are not exposed by the review list contract.
- Review DTO does not expose a verified-purchase flag, vendor response moderation controls, or customer profile details.
- Review subjects currently cover Product, Fresh365 delivery/subscription, and generic service orders. Restaurant, vendor, and delivery-partner subjects are not separate backend types.
- Analytics does not return rating distribution, trends, low/top-rated lists, vendor performance, branch performance, or delivery-partner performance.
- No review-specific audit-history endpoint is exposed.

The UI labels these gaps as unavailable rather than fabricating values.
