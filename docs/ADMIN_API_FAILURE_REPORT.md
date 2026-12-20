# Admin API failure report

- Local Backend readiness reported database connectivity; unauthenticated tenant API access returned 401 as expected.
- Authenticated requests for tenant list, plan list, tenant details, admins, and config history returned successful responses during browser smoke testing.
- Campaign/customer-device query loaded zero active device tokens; this is an empty synthetic fixture, not a send failure.
- No API errors were visible in the tested screens. This is limited observation, not a full API failure audit. Browser console collection and all-screen request assertions were not run.
- Backend test output reported a Mongoose duplicate `customerId` schema-index warning. It did not fail tests, but should be resolved in a later backend maintenance pass.
