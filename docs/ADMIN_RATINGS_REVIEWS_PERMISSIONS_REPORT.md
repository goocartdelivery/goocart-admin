# Permissions and isolation

- The sidebar entry uses the existing `reviews` permission key.
- Super Admin/Admin receive the module through the existing unrestricted navigation path.
- Franchise and Branch Admin visibility continues to be controlled by the existing permission map.
- API calls remain authenticated and rely on backend `tenantFilter` enforcement; the frontend does not allow switching tenant or branch outside the existing scope bar.
- Moderation buttons are real API actions and are not displayed as pretend controls for unsupported categories.

The backend should additionally enforce explicit branch filtering when review data is expanded beyond the current tenant-scoped contract.
