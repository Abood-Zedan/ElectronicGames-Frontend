# Phase 6 — Orders Management

## Verified source contracts

Backend sources inspected read-only under the sibling `ElectronicGames` project:

- `ElectronicGames.PL/Areas/Admin/Controllers/OrdersController.cs` (class `AdminOrdersController`).
- `ElectronicGames.BLL/Services/Interface/IOrderService.cs` and `Services/Classes/OrderService.cs`.
- `ElectronicGames.DAL/Repository/Interface/IOrderRepository.cs` and `Repository/Classes/OrderRepository.cs`.
- `ElectronicGames.DAL/Dto/Requests/{AdminOrderFilterRequest,ShipOrderRequest,DeliverOrderRequest,CancelOrderRequest}.cs`.
- `ElectronicGames.DAL/Dto/Responses/{AdminOrderSummaryResponse,AdminOrderDetailsResponse,OrderStatisticsResponse,BundleOrderLineResponse}.cs`.
- `ElectronicGames.DAL/Models/{Order,OrderItem,OrderBundleItem}.cs` and `ElectronicGames.BLL/Services/Classes/CheckoutService.cs`.

The exact prefix is `/api/Admin/AdminOrders`. Every operation below requires JWT authentication and either **Admin or SuperAdmin**. Responses use the existing `ServiceResult<T>` envelope, normalized by the centralized Axios client. No new HTTP client, endpoint, token storage, dependency, or backend change was introduced.

## API availability audit

| Method / suffix | Request | Response `T` | Validation and actual behavior | Frontend availability |
| --- | --- | --- | --- | --- |
| GET `GetAll` | Query `AdminOrderFilterRequest`: `Status`, `PaymentMethod`, `PaymentStatus`, `From`, `To`, `Page` | `PagedResult<AdminOrderSummaryResponse>` | Page >= 1; fixed page size 20; From <= To; optional enum filters; newest OrderDate then Id descending. Dates are inclusive whole days. Count uses the same filters as the list. | Implemented; server-side pagination/filtering. No fabricated customer or ID search. |
| GET `GetById/{id:int}` | Integer route ID | `AdminOrderDetailsResponse` | Missing order => 404 `ORDER_NOT_FOUND`. Includes saved product and bundle lines, customer contact and delivery data. | Implemented details dialog; cancellation-safe reads with AbortController. |
| GET `Statistics` | Optional `from`, `to` dates | `OrderStatisticsResponse` | From <= To; inclusive date range; aggregates all matching orders, not a page. Empty dataset returns zero-valued statistics. | Existing statistics adapter reused. This page requests all-time statistics; clearly independent of table filters. |
| PATCH `Approve/{id:int}` | No body | `AdminOrderDetailsResponse` | Pending only. Visa must already be Paid. Updates only order status. Atomic comparison of observed order/payment state; conflict => 409. | Explicit confirmation; no optimistic status changes. |
| PATCH `Ship/{id:int}` | `ShipOrderRequest`: `CarrierName`, `TrackingNumber` | `AdminOrderDetailsResponse` | Approved only; both strings required, trimmed, max 100 chars. Saves carrier/tracking and UTC shipped date; payment unchanged. Conditional atomic update. | Confirmation with required inputs. |
| PATCH `Deliver/{id:int}` | `DeliverOrderRequest`: `ConfirmCashCollected` boolean | `AdminOrderDetailsResponse` | Shipped only. Cash requires explicit collection confirmation and Pending payment; backend atomically marks payment Paid, status Delivered, and saves UTC delivery date. Visa path does not modify payment. | Explicit confirmation; Cash collection acknowledgement required. No separate mark-paid operation. |
| PATCH `Cancel/{id:int}` | `CancelOrderRequest`: optional Reason max 500 chars, ConfirmShipmentReturned boolean default false | `AdminOrderDetailsResponse` | See discrepancy below. Not a generic status update. | **Disabled; intentionally no frontend cancellation service or working action.** |

Missing operations: generic status editing/reversal, customer/name/order-ID list search, independent mark-paid/refund/payment-processing operations. No frontend-only substitutes were added.

## Mapping and historical integrity

`src/adapters/adminOrderAdapter.js` validates and maps numeric IDs, enums, totals, page metadata, and saved items. It does not reuse the Overview adapter that intentionally slices recent orders to five. Identity `UserId` remains a string.

- Summary: Id, UserId, CustomerName, Status, PaymentMethod, PaymentStatus, TotalAmount, OrderDate, ItemsCount.
- Details add CustomerEmail, CustomerPhoneNumber, City, Street, CarrierName, TrackingNumber, PaymentId, ShippedDate, DeliveredDate, Items, BundleItems. Optional absent information is shown as "Not provided" rather than fabricated.
- Regular items: ProductId, saved ProductName, Count, saved Price, nullable OriginalPrice/Discount, saved TotalPrice. No current product lookup or recalculation. No regular product-image field exists in this DTO.
- Bundle snapshots: BundleId, Version, Name, Description, Image, Quantity, UnitPrice, LineTotal, component ProductId/ProductName/Image/QuantityPerBundle. Image URLs pass through `resolveAssetUrl`; absent/rejected/broken images do not become fake product images.
- Final saved TotalAmount is authoritative. No inferred shipping/tax/subtotal/discount aggregate is displayed. Nullable legacy prices/discounts stay nullable.
- UTC normalization follows the existing Overview convention: SQL DateTime values without an offset are treated as UTC. UI date headings explicitly say UTC. Currency uses the existing ILS formatter.

## Status and payment rules

Order enum: Pending=1, Canceled=2, Approved=3, Shipped=4, Delivered=5. Payment methods: Cash=1, Visa=2. Payment statuses: Pending=1, Paid=2, Failed=3, Refunded=4. Responses contain enum names; query filters use those names.

Supported UI chain: Pending → Approved → Shipped → Delivered, with the payment guards above. Delivered/Canceled have no further fulfillment actions. No payment gateway, refund, or direct payment-status control was added. Checkout currently accepts only Cash on Delivery; Visa is displayed when present in historical records.

### Cancellation discrepancy and stock integrity

The agreed rule is Pending-only cancellation. `OrderService.CancelAsync` instead allows **Pending, Approved, or Shipped product-only orders**. Bundle-containing orders are restricted to Pending by both service and repository. A Shipped product-only order requires `ConfirmShipmentReturned`. Paid Visa cancellation is blocked with `REFUND_REQUIRED`. Canceled/Delivered return `INVALID_ORDER_STATE`; cancellation is not an idempotent success operation.

`TryCancelAndRestoreStockAsync` uses a transaction and compares observed status/payment state, restores aggregate product demand including saved bundle components, checks overflow/missing products, and commits only if every update succeeds. Payment status is not changed by cancellation. A concurrent duplicate cancellation cannot restore stock twice; its comparison fails. However, the endpoint does **not** accept the frontend's expected Pending status: an order approved between the detail read and cancellation request could still be canceled. A frontend-only Pending check cannot enforce the agreed policy safely.

Therefore cancellation stays disabled for this phase. The UI explains the backend limitation for Pending orders and the status restriction for other orders. No cancellation requests, stock restoration, or payment changes are performed by the frontend. This is an explicit remaining limitation, not a completed cancellation workflow.

Checkout separately snapshots prices and bundle data and deducts combined demand atomically inside its transaction. Approval, shipping, and delivery do not restore/deduct stock. Existing checkout code was inspected but not changed.

## Reliability and UI scope

- Independent statistics, list and detail loading/error/retry states, zero-order states, server-side filter reset and pagination. Failed statistics never hide a successful list.
- Fresh details are loaded before offering actions. Confirmation is dismissible before submission; duplicate submissions and modal closing/detail reloading are blocked while a mutation runs.
- Only a successful backend response followed by refreshed GET data updates displayed status. Success reloads details, list and statistics. No automatic mutation retries.
- Ambiguous responses and `ORDER_CONFLICT` lock further mutations until a successful detail read. A failed reload leaves actions unavailable. Malformed mutation success payloads are also treated as uncertain.
- Shared Dashboard layout/sidebar/header and role protection are preserved. `/admin/orders` and `/superadmin/orders` use the same page; Customers remain denied. No public shopping provider is mounted for dashboard routes.
- Styles are scoped to `orders-*`; responsive containment is tested at 320, 375, 390, 428, 768, 1024 and 1440px. Wide tables scroll inside their own region; keyboard focus and reduced-motion rules are included.

## Verification approach

New service/adapter/unit, JSDOM full-App interaction, and CSS layout tests use isolated test fixtures through the real centralized Axios client. They do not create Azure records or use runtime mock fallbacks. Regression tests retain existing role, Bundles, navigation, logout, authentication and storefront assertions; only the obsolete Orders placeholder expectation changes to the implemented page.

No live authenticated order transitions are executed during verification. Browser screenshot QA and authenticated Azure integration with real orders remain deployment checks. Backend, database, migrations and Azure resources are outside this patch.

## Files in this phase

Added:

- `src/adapters/adminOrderAdapter.js`
- `src/services/adminOrderService.js`
- `src/utils/orderManagement.js`
- `src/pages/dashboard/OrdersManagementPage.jsx`
- `src/components/dashboard/ManagedOrderDetails.jsx`
- `src/components/dashboard/OrderStatusBadge.jsx`
- `src/styles/dashboard/orders.css`
- `tests/fixtures/adminOrders.js`
- `tests/order-management.test.js`
- `tests/order-management-ui.test.js`
- `tests/order-management-layout.test.js`
- `docs/phase6-orders-management.md`

Modified:

- `src/App.jsx`: create/inject the Orders service with the existing API client for both protected dashboard roots.
- `src/components/dashboard/DashboardLayout.jsx`: mount the Orders page instead of the existing placeholder, retaining the shared navigation and guards.
- `tests/dashboard-ui.test.js`: replace only the obsolete Orders placeholder expectation with the implemented Management heading/container expectation. Existing assertions and test cases remain intact.

The working tree includes earlier phases and unrelated pre-existing work. A file-hash comparison against the start of Phase 6 confirms this phase's scope is exactly the 12 additions and 3 modifications above, with no deletions. No formatter was run.

## Actual verification results

- Orders-specific tests: **27 passed, 0 failed**.
- Dashboard foundation UI tests: **8 passed, 0 failed**.
- Complete unit/layout suite, run serially: **288 passed, 0 failed, 0 skipped** (includes the two groups above and previous-phase regressions).
- Authentication interaction suite: **31 PASS groups**, exit 0.
- Storefront interaction suite: **33 PASS groups**, exit 0.
- ESLint: passed, exit 0.
- Production build: passed, exit 0. Main JS is 608.82 kB minified (188.75 kB gzip); Vite reports the existing non-blocking >500 kB chunk warning.
- `git diff --check`: passed.
- `reference-homepage.html` SHA256 remains `9D7DC712913D8D0C2C206647EF01C548FF7F80372B039E676FADC11D9715F3AF`.

CSS layout checks cover the requested widths; JSDOM verifies component interactions, not browser pixel rendering. No Azure account credentials, live order mutations, database records, migrations or infrastructure changes were used for testing.
