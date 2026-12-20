# Admin role test matrix

Seven synthetic accounts/role fixtures were created by the isolated QA seed according to backend-supported roles: Super Admin, Franchise A Admin, Franchise B Admin, Branch A1 Admin, Branch A2 Admin, Finance Admin, and Support Admin.

| Role | Fixture exists | Browser tested | Outcome |
|---|---:|---:|---|
| Super Admin | Yes | Yes | Login and authorized navigation verified |
| Franchise A Admin | Yes | No | NOT TESTED |
| Franchise B Admin | Yes | No | NOT TESTED |
| Branch A1 Admin | Yes | No | NOT TESTED |
| Branch A2 Admin | Yes | No | NOT TESTED |
| Finance Admin | Yes | No | NOT TESTED |
| Support Admin | Yes | No | NOT TESTED |

Do not infer permissions or record isolation solely from fixture creation. Need per-role screen/action assertions, tenant/branch boundary tests, and account-switch/logout verification in browser.
