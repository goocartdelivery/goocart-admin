# Admin test report

Updated 2026-12-13.

## Verification run

- `npm run typecheck` — passed.
- `npx eslint app/tenant-admin.tsx` — passed with no findings.
- `npm test` — passed. The production webpack build completed and the rendered-HTML test passed (1/1).
- `npm run lint` — failed on 8 findings in the pre-existing `app/page.tsx`, including unused legacy symbols and React hook/ref lint rules. The new tenant module has no focused-lint findings. Seven existing image optimization warnings are also reported.

The rendered-HTML test had a stale source assertion for the Admin role split after that logic had been factored into a local variable. The assertion now checks the current implementation. The test command uses Node's `--test-force-exit` option because the Windows test process retained a child handle after reporting its result; this allows CI and local runs to terminate reliably.

## Coverage limits

No browser-driven tests currently exercise franchise onboarding, role-specific menus, branch assignment, plan limits, tenant configuration version conflicts or rollback. These require authenticated test fixtures and a backend test environment. A successful type check or build does not establish tenant-isolation security; authorization remains a backend responsibility.
