# Known issues / backend follow-up

The current backend contract cannot yet satisfy the complete V02 scope. Add server-side support before exposing these as active controls:

1. Review search, report-only filtering, branch filtering and a dedicated review detail endpoint.
2. Verified purchase, customer display data, vendor responses and moderation audit history in the DTO.
3. Explicit Restaurant, Vendor, Delivery Partner, Bike Taxi and Parcel subject models with tenant/branch ownership.
4. Analytics for rating distribution, trends, low-rated and top-rated products, vendor/branch performance, Fresh365 delivery satisfaction and partner performance.
5. A catalog endpoint that consistently returns approved review count fields for every service, including Food.

The frontend intentionally shows “Unavailable” for unsupported screens and does not create fake analytics or fake permissions.
