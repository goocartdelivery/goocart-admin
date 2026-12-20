# Admin UI component inventory

## Shared components added in Phase 1

| Component | Source | Used for | Status |
|---|---|---|---|
| `AdminShell` | `features/shell/admin-shell.tsx` | Grouped, role-filtered sidebar; collapse preference; mobile drawer; sign-out; page breadcrumb and URL history | Integrated in Admin and Telecaller routes; browser use blocked by missing local API |
| `MetricGrid` | `features/admin-components.tsx` | Existing KPI/summary cards | Integrated through `Kpis` |
| `PageHeader` | `features/admin-components.tsx` | Standard section eyebrow, title and description | Integrated through `WorkspacePage` |
| `StatusBadge` | `features/admin-components.tsx` | Status text and existing status classes | Integrated through `Status` |
| `EmptyState` | `features/admin-components.tsx` | Empty and no-result messages | Integrated through `Empty` |
| `SectionContainer` | `features/admin-components.tsx` | Reusable titled content section | Available; not yet migrated across business screens |
| `TableFrame` | `features/admin-components.tsx` | Accessible named region for horizontally scrollable tables | Available; not yet migrated across business screens |

## Existing feature components retained

- `features/branches/branch-management.tsx`: branch editor, zone settings, polygon editor and serviceability check.
- `app/tenant-admin.tsx`: franchise/branch console, onboarding, details, plans and settings.
- `app/coupons-studio.tsx`: coupon create/edit and targeting workflow.
- `app/promotional-notifications.tsx`: campaign form, audience, image, schedule and history.
- `app/page.tsx`: current domain screens and shared API/data types. It remains a large module and still needs incremental feature extraction.

## Shared frontend primitives already present in source

`app/page.tsx` has existing `WorkspacePage`, `Kpis`, `Status`, `Empty`, `Pager`, upload fields, forms, tables, detail panels, and settlement components. Many feature-specific tables, search controls, filters, drawers and dialogs are still local to the page module. A TypeScript AST inventory of the seven primary Admin UI files found **162 JSX button render sites**, **136 button sites with an `onClick` attribute**, **28 form render sites**, and **one explicit `role="dialog"` site**. These are source render sites, not unique visible buttons or proof of runtime interaction.

## Shared grid and visual system

`app/globals.css` now defines the requested GooCart colors and spacing tokens, a 12-column desktop utility grid, 8-column tablet behavior, 4-column mobile behavior, responsive metric cards, contained table scrolling, focus rings, and a mobile navigation drawer. Existing screen-specific CSS remains in place. The CSS rules were statically inspected; viewport rendering was blocked by the local API startup requirement.

## Not yet extracted as shared components

Global search, filter bar, data table, pagination, wizard, document uploader, confirmation dialog, detail drawer, activity timeline, loading skeleton, financial summary and mobile preview still need consolidation. Existing feature controls were retained and lint rules were not disabled.
