# Phase 7 — Customers Management

## Verified contracts and authorization

The following sibling Backend files were inspected **read-only**:

- `ElectronicGames.PL/Areas/Admin/Controllers/UsersController.cs`.
- `ElectronicGames.BLL/Services/Classes/UserService.cs` and `Services/Interface/IUserService.cs`.
- `ElectronicGames.DAL/Repository/Classes/UserRepository.cs` and `Repository/Interface/IUserRepository.cs`.
- `ElectronicGames.DAL/Dto/Requests/UserFilterRequest.cs` and `Dto/Responses/{UserManagementResponse,CustomerOrderContactResponse,UserAccountStatusResponse}.cs`.
- `ElectronicGames.DAL/Models/User.cs` (Identity-derived model).
- `ElectronicGames.BLL/Services/Classes/AuthenticationService.cs`, `ElectronicGames.PL/Authentication/LiveAccountJwtBearerEvents.cs`, and its registration in `Program.cs`.
- Existing Admin and Customer Orders controllers, the OrderService/OrderRepository contracts, and the completed Phase 6 frontend service/adapters.

All requests below use the existing centralized Axios client with `auth: true`. Identity IDs remain opaque strings; they are never converted into product/order numeric IDs. Responses use the existing normalized `ServiceResult<T>` envelope.

## API availability table

| Method / exact endpoint | Required roles | Request / validation | Response `T` and actual behavior | Phase 7 use |
| --- | --- | --- | --- | --- |
| GET `/api/Admin/Users/GetAll` | SuperAdmin | `UserFilterRequest`: Page >= 1 and <= floor(Int32.MaxValue/20), optional Search max 100 chars | `PagedResult<UserManagementResponse>`; fixed 20 rows; search in name/email/phone; ordered by FullName then Id; includes all roles and customers without orders. No role/status/city query filters. | Load all pages with no Search; validate consistent metadata and unique IDs; only then filter to customers and expose a complete customer count. |
| GET `/api/Admin/Users/GetById/{id}` | SuperAdmin | Nonblank string ID | `UserManagementResponse`, or 404 `USER_NOT_FOUND`; roles, address, registration and activation included. | Fresh details; reject non-customer or administrative mixed-role targets before displaying them. |
| GET `/api/Admin/Users/Customers` | Admin, SuperAdmin | Same `UserFilterRequest` | `PagedResult<CustomerOrderContactResponse>`; fixed 20 rows; server name/email/phone search; count/list share the same eligibility query. | Admin paginated listing and exact matching count. |
| GET `/api/Admin/Users/Customers/{id}` | Admin, SuperAdmin | Nonblank string ID | `CustomerOrderContactResponse`, or 404; same eligibility scope as the customer list. | Admin details, without fabricating missing fields. |
| PATCH `/api/Admin/Users/Enable/{id}` | SuperAdmin | Nonblank string ID, no body | `UserAccountStatusResponse`; sets IsActive=true using UserManager in a serializable transaction. SuperAdmin targets are protected. | SuperAdmin customer-only action after a fresh eligibility/status read and confirmation. |
| PATCH `/api/Admin/Users/Disable/{id}` | SuperAdmin | Nonblank string ID, no body | `UserAccountStatusResponse`; sets IsActive=false; SuperAdmin targets protected. Orders are not modified or deleted. | SuperAdmin customer-only action after a fresh eligibility/status read and confirmation. |
| GET `/api/Admin/AdminOrders/GetAll` | Admin, SuperAdmin | Existing `AdminOrderFilterRequest`; this feature sends only Page, fixed 20 rows | `PagedResult<AdminOrderSummaryResponse>`; includes string UserId but has no customer/UserId filter. | Load all pages, validate completeness/consistency/unique order IDs, then select exact customer UserId matches. No partial history/count is returned after a later page failure. |
| GET `/api/Admin/AdminOrders/GetById/{id:int}` | Admin, SuperAdmin | Positive numeric order ID | `AdminOrderDetailsResponse`, including historical product and bundle snapshots | Reuse Phase 6 service/adapter; verify UserId matches the selected customer before rendering read-only saved details. |

Other audited capabilities remain outside this phase:

- POST `/api/Admin/Users/CreateAdmin` (`CreateAdminRequest`) is SuperAdmin-only, returning `UserManagementResponse`. FullName is required/max 200, PhoneNumber is required/Phone/max 30, optional Email is EmailAddress/max 256, and Password is required with normal Identity validation. The service checks duplicates and the configured Admin role, then creates the account and assigns Admin inside a transaction. This is not customer creation and is not exposed here.
- PATCH `/api/Admin/Users/Update/{id}` (`UpdateUserRequest`) is SuperAdmin-only, returning `UserManagementResponse`. Optional FullName/City max 200, Street max 300, Email EmailAddress/max 256, PhoneNumber Phone/max 30; supplied name/phone cannot be whitespace. Duplicate contacts and SuperAdmin targets are rejected; updates use Identity and a transaction. Customer profile editing is not part of this phase. Neither this operation nor Admin Management behavior was changed.
- `/api/Customer/Orders` and `/api/Customer/Orders/{id}` require Customer and derive ownership from the authenticated principal. They cannot be used to impersonate another customer from a Dashboard.
- No customer deletion, customer-specific Admin order-history route, role/status/city server filter, or customer aggregate order-count field exists in the inspected contracts. No endpoint or request field was invented.

## Customer counts, role separation and search

`UserRepository.EligibleCustomers()` requires an associated order and the Customer role and excludes either Admin or SuperAdmin membership. It is shared by list, count, search, and direct customer lookup. **Admin's scope is customers with orders**, not all registered customers. Its contact DTO omits roles; the verified backend eligibility query supplies the scope, not an invented frontend Roles field. Admin never calls all-user/detail-management or activation endpoints.

SuperAdmin loads every user page before counting: an account qualifies only when its actual roles contain Customer and contain neither Admin nor SuperAdmin (matching the existing Overview convention). Administrative mixed-role accounts and unassigned accounts are excluded. Both customers with and without orders are included. Missing/malformed role data fails instead of guessing. Duplicate IDs, incomplete pages, changed total counts, or failed later pages prevent a partial total from being shown.

SuperAdmin search/status/city filtering and 20-row display pagination are explicitly **client-side after a complete collection has loaded**. Admin search and pagination are **server-side** and use the actual filtered TotalCount metadata. Admin status/city controls are absent. Search applies to name, phone and email, matching backend semantics; no unsupported backend filters are sent.

Neither the user nor order pagination API provides a snapshot/version token. Checks detect inconsistent totals and duplicate IDs, but cannot prove a point-in-time snapshot during all possible concurrent changes. Refresh retries the read explicitly; no automatic retry/replay was added.

## DTO mapping and privacy

`src/adapters/customerManagementAdapter.js` whitelists only the verified DTO fields:

- Contact: Id, FullName, Email, PhoneNumber.
- Managed account: contact fields plus City, Street, CreatedAt, IsActive, Roles.
- Activation response: Id, IsActive.

Optional missing contacts/addresses show "Not provided". Admin does not receive fabricated registration, address, role or activation values. There is no OrdersCount field, so the customer list does not display one. Registration dates use the existing UTC normalization/formatting convention and are labeled UTC.

Password hashes, reset codes/hashes, tokens, security stamps and arbitrary extra Identity properties are never copied into the customer model or rendered. No raw DTO JSON panel was added.

## Details and order history

Details load independently of order history. Failed/slow history never hides a successful customer profile. The history component loads all existing Admin order pages only when a customer dialog opens and returns only exact string-UserId matches after the entire traversal succeeds. A zero count is displayed only after successful complete reads; a partial failure is an error, not "no orders".

History display pagination is local, 20 customer orders per page; the source pages remain server-paginated. Selected saved order details reuse `createAdminOrderService` and its adapter, verify customer ownership, and show saved Price/OriginalPrice/Discount/TotalPrice and bundle versions/prices/components. No current product lookup or historical recalculation occurs. Existing OrderStatusBadge, currency and date formatting are reused. No order transitions, cancellation, payment or stock writes are available in this feature.

The absence of a customer-filtered Admin order endpoint means history traversal may be expensive for a large order dataset. All-page loading is explicit in the UI. A targeted backend contract would be a future backend task, not part of this patch.

## Activation behavior and safeguards

Only SuperAdmin sees Enable for disabled customers or Disable for active customers. Both require confirmation; disabling explains that login and existing authenticated requests will be denied, while orders remain unchanged. Admin has read-only customer contacts. The service rejects non-SuperAdmin activation attempts before dispatch and also prevents targeting the caller's own account.

Before each write, a fresh GetById verifies customer roles and current activation state. Changed roles, mixed administrative roles, or stale status block the write. The backend separately enforces SuperAdmin caller authorization and protects every SuperAdmin target; UI visibility is not treated as a backend security boundary.

The activation endpoint itself is broad: it may target Admin or Customer accounts and does not accept an expected-role/status precondition. The fresh frontend preflight reduces stale-target mistakes but is not atomic with PATCH. Concurrent role changes between those requests cannot be ruled out by this frontend; no stronger backend guarantee is claimed. SuperAdmin target protection remains enforced on the server.

Requests are guarded against duplicate submission; closing and detail reload are blocked during activation. Actual backend errors are shown without optimistically changing status. On success, details and list are reloaded. Unknown outcomes, malformed success payloads, USER_CONFLICT and protected/changed-target responses block more writes until details successfully reload. Failed reloads do not unlock actions. There are no automatic retries.

`AuthenticationService.LoginAsync` rejects inactive accounts with ACCOUNT_DISABLED. Registered `LiveAccountJwtBearerEvents.TokenValidated` rejects inactive users and tokens with removed roles on subsequent authenticated requests. Activation updates only IsActive through UserManager; it does not cancel, delete or update orders and does not clear cart/wishlist records.

## Files in this phase

Added:

- `src/adapters/customerManagementAdapter.js`
- `src/services/customerManagementService.js`
- `src/utils/customerManagement.js`
- `src/pages/dashboard/CustomersManagementPage.jsx`
- `src/components/dashboard/ManagedCustomerDetails.jsx`
- `src/components/dashboard/CustomerOrderHistory.jsx`
- `src/components/dashboard/CustomerAccountStatus.jsx`
- `src/styles/dashboard/customers.css`
- `tests/fixtures/customerManagement.js`
- `tests/customer-management.test.js`
- `tests/customer-management-ui.test.js`
- `tests/customer-management-layout.test.js`
- `docs/phase7-customers-management.md`

Modified:

- `src/App.jsx`: create/inject the customer service through the existing API client for both protected Dashboard roots.
- `src/components/dashboard/DashboardLayout.jsx`: mount Customers Management instead of the existing placeholder. Existing navigation/guards remain intact.
- `tests/dashboard-ui.test.js`: replace only the obsolete Customers placeholder expectation with the implemented Management heading/container assertion. No existing test case or authorization/navigation/logout/Bundles assertion is removed.

No previous management page, API client, auth logic, shopping logic, package, storefront style/component or reference HTML file was changed. No formatter was run. The working tree contains pre-existing work; this manifest describes only Phase 7.

## Verification boundaries

Tests use isolated DTO fixtures through the actual centralized Axios client. They never mutate Azure accounts or orders and do not supply runtime mock fallbacks. Responsive CSS checks cover 320, 375, 390, 428, 768, 1024 and 1440px; JSDOM covers full-App interactions. Browser pixel rendering and authenticated Azure tests with real accounts remain deployment verification work.

Backend, database, migrations and Azure resources remain untouched.

File hashes compared against the start of Phase 7 confirm exactly the 13 additions and 3 modifications listed above, with no deletions. Earlier working-tree changes were preserved.

## Actual final verification results

- Customer-specific adapter/service/unit, full-App UI and layout tests: **36 passed, 0 failed**.
- Dashboard foundation UI tests: **8 passed, 0 failed**.
- Complete unit/layout suite, run serially: **324 passed, 0 failed, 0 skipped**. This includes customer tests, Dashboard foundation, Overview, Products, Categories, Brands, Orders, auth and shopping regressions.
- Authentication interaction suite: **31 PASS groups**, exit 0, including StrictMode expiry and Web Locks scenarios.
- Storefront interaction suite: **33 PASS groups**, exit 0, including carousel, routing, informational page, guest cart/wishlist and persistence checks.
- ESLint: passed, exit 0.
- Production build: passed, exit 0. Main JS is 629.56 kB minified (192.87 kB gzip); Vite retains the non-blocking >500 kB chunk warning.
- `git diff --check`: passed.
- `reference-homepage.html` SHA256 remains `9D7DC712913D8D0C2C206647EF01C548FF7F80372B039E676FADC11D9715F3AF`.

No live account activation, customer update, order mutation or database write was executed. Remaining limitations are the verified Admin contact scope/missing fields, all-page history traversal cost, non-snapshot pagination, and non-atomic role preflight described above. Browser visual QA and live authenticated Azure verification remain deployment checks.
