# Phase 10 — Trending Offers Management

Dashboard routes: `/admin/trending-offers` and `/superadmin/trending-offers`. Both reuse the existing DashboardLayout, navigation label, AuthProvider and role guards. Customer access and access to the opposite administrative root remain denied.

## Read-only backend audit

Inspected actual sibling backend source:

- Admin and Customer `TrendingOffersController.cs` under `ElectronicGames.PL/Areas/*/Controllers`.
- DAL `Models/TrendingOffer.cs`, `Dto/Requests/TrendingOfferRequest.cs`, `Dto/Responses/TrendingOfferResponse.cs`, `ProductResponse.cs`.
- BLL `Services/Interface/ITrendingOfferService.cs` and `Services/Classes/TrendingOfferService.cs`.
- DAL `Repository/Interface/ITrendingOfferRepository.cs`, `Repository/Classes/TrendingOfferRepository.cs`, `Utils/TrendingOfferOrdering.cs` and the TrendingOffer mapping in `Data/ApplicationDbContext.cs`.
- Existing Admin Products controller/service/repository for read-only product choices.
- Existing frontend Axios client, nested offer/product adapters, admin product service, Dashboard wiring, shared dialogs/images, homepage section and prior management conventions.

No backend application, migration or verification executable was started. Source inspection does not claim live Azure mutation verification.

## API availability table

All responses use the existing ServiceResult envelope and central normalization.

| Method / exact path | Request DTO | Response data | Roles | Validation / actual behavior | Status |
|---|---|---|---|---|---|
| GET `/api/Admin/TrendingOffers/GetAll` | None | `List<TrendingOfferResponse>` | Admin, SuperAdmin | Complete collection, including offers whose product/category is inactive; ordered by DisplayOrder then ProductId; empty is 200 `[]` | Available |
| POST `/api/Admin/TrendingOffers/Add` | JSON `AddTrendingOfferRequest` | `TrendingOfferResponse` | Admin, SuperAdmin | Numeric ProductId 1..Int32.MaxValue; required DisplayOrder 1..1,000,000 and within 1..N+1; existing product required; duplicate product rejected; inserts and shifts later positions | Available |
| PATCH `/api/Admin/TrendingOffers/Update/{productId:int}` | JSON `UpdateTrendingOfferRequest` | `TrendingOfferResponse` | Admin, SuperAdmin | Required DisplayOrder 1..1,000,000 and within 1..N; association must exist; moves it and shifts intervening positions; same-position backend request is a no-op | Available |
| DELETE `/api/Admin/TrendingOffers/Remove/{productId:int}` | No body | Success string | Admin, SuperAdmin | Association must exist; deletes only the association and compacts later positions | Available |
| GET `/api/Admin/Products/GetAll` | None | `List<ProductResponse>` | Admin, SuperAdmin | Existing complete product choices API; includes all products; existing admin service maps the known 404 `Products is empty` response to `[]` | Reused unchanged |
| GET `/api/Customer/TrendingOffers/Active` | None | `List<TrendingOfferResponse>` | Anonymous | Includes only products with active product AND category status; no quantity/discount restriction; preserves global positions, so filtered positions can have gaps | Existing storefront service unchanged |

Not exposed: offer-details endpoint, offer/section activation, bulk add, bulk replacement/reorder, pagination, server search/filtering, product/category activation status in this DTO. No corresponding fake controls, fields or endpoints are introduced. A position form uses the verified single-item PATCH; it does not simulate persistence locally.

## DTO mapping and product integrity

`TrendingOffer` has only ProductId (primary key and one-to-one product foreign key), Product, and DisplayOrder. Product deletion cascades to its association, not the reverse. DisplayOrder has a unique index and a 1..1,000,000 constraint.

`AddTrendingOfferRequest`: `ProductId`, `DisplayOrder`. `UpdateTrendingOfferRequest`: `DisplayOrder` only. Frontend bodies use these exact properties; there is no invented offer ID, price, discount, status, or product mutation payload.

`TrendingOfferResponse`: `displayOrder` and nested `product`. `ProductResponse` supplies id, nullable brandId, name, description, price, discount, quantity, condition, mainImageUrl and subImagesUrl. Existing `adaptTrendingOffer` reuses `adaptProduct`, preserves numeric product ID as the association key and resolves assets centrally. Original price is DTO price; percentage discount is DTO discount; selling price uses the existing decimal rounding adapter. Stock quantity is the actual quantity. Missing brand names/category relationships/activation information are not fabricated.

The new admin service validates complete array shape, unique products and consecutive positions before showing counts or permitting writes. It reuses the existing adapter; the public service is unchanged and continues allowing legitimate filtered order gaps. Search is explicitly client-side over the complete collection. Counts are derived from that complete collection, not a fabricated totalCount DTO.

## Eligibility, selection and availability

The Add service checks product existence and duplicate membership; it does not require stock, a discount, or active product/category status. The selector therefore allows zero-stock and undiscounted products, disables already configured products, and displays real product information. The backend remains authoritative if another administrator changes or deletes a product after choices load.

The Admin Products DTO does not expose product/category activation, so public visibility cannot be accurately predicted per row. The page explains this limitation. No misleading Active/Inactive badge or enable/disable action is displayed. Product stock alone is not treated as an activation signal.

Only one product may be added per request. Product choices load through the existing authenticated admin product service when opening the Add dialog. Choice loading, empty catalogs, no search matches, errors/retries and missing selected products are handled. Selections survive validation and API failures. Existing product selectors were reviewed; the bundle selector requires quantities and complete component replacement, so a focused native single-product selector follows the same accessible patterns without changing bundle functionality.

## Ordering and safe removal

Positions are consecutive 1..N. Add inserts at 1..N+1. Update accepts 1..N and shifts intervening associations. Remove closes the gap. The frontend validates current complete-list bounds even when the visible list is searched; all shifts and persistence remain backend operations.

The backend wraps ordering mutations in a SQL transaction with an exclusive transaction-owned `sp_getapplock` (10-second acquisition timeout). It checks ordering consistency and returns 409 `TRENDING_OFFER_ORDERING_CONFLICT` on relevant SQL/EF failures. Duplicate products return 409 `TRENDING_OFFER_EXISTS`; absent products/associations return their verified 404 codes. An inconsistent backend collection requires backend normalization; this phase does not run migrations or repair records.

Confirmed removal executes DELETE against TrendingOffers only. It does not delete products, product images, stock, orders, categories or brands. Product association shifts are expected. Other homepage sections continue reading their unchanged product sources.

## Reliability and storefront preservation

All requests use the existing central Axios client with auth and AbortController support. There are no additional transports or automatic retries. Synchronous ref locks prevent duplicate mutation submissions, busy dialogs cannot be dismissed, and successful operations reload actual server collection data. No optimistic reorder/removal is applied.

Uncertain mutation outcomes, ordering conflicts, duplicate conflicts and missing records block further writes until a successful fresh collection read. Failed refreshes do not unlock writes. Draft selections and positions remain visible after failures; users can close the dialog and inspect fresh state before retrying.

The homepage, public offer service/adapter, product adapter/cards, prices, shopping logic, Header/Footer, Hero Slider, bundles and reference HTML remain unchanged from the Phase 10 baseline. The homepage retains `.slice(0, 6)` for public offers. The existing interaction suite verifies six distinct offers, prices, navigation, purchases and shopping persistence. New isolated fixtures test insertion/movement/removal and public membership/order while asserting unchanged products, historical orders and relationships. Those fixture mutations do not write to Azure or a database.

## File inventory

Created:

- `src/services/adminTrendingOfferService.js`
- `src/utils/trendingOfferManagement.js`
- `src/pages/dashboard/TrendingOffersManagementPage.jsx`
- `src/components/dashboard/TrendingOfferForm.jsx`
- `src/components/dashboard/TrendingProductSelector.jsx`
- `src/styles/dashboard/trending-management.css`
- `tests/fixtures/adminTrendingOffers.js`
- `tests/trending-management.test.js`
- `tests/trending-management-ui.test.js`
- `tests/trending-management-layout.test.js`
- `docs/phase10-trending-offers-management.md`

Modified:

- `src/App.jsx` — instantiate/inject the banner-independent Trending Offers service for both existing protected roots.
- `src/components/dashboard/DashboardLayout.jsx` — replace the existing Trending Offers placeholder with the shared management page.
- `tests/dashboard-ui.test.js` — allow only the verified collection GET, assert the implemented route/page, extend anonymous and role-denial checks. Existing authorization, Bundles, banner, navigation, mobile drawer, logout and shopping-isolation assertions are retained.

No dependencies, API configuration, backend files, migrations, database records or Azure resources are changed.

## Verification and remaining limits

Actual final outcomes:

- Focused Trending Offers + Dashboard UI run: 51 passed, 0 failed (43 Trending Offers tests/subtests and 8 Dashboard tests/subtests).
- Complete serial `node --test --test-concurrency=1 tests/*.test.js`: 453 passed, 0 failed, 0 skipped.
- `npm.cmd run test:auth:ui`: 31 PASS groups, exit 0, including StrictMode and Web Locks.
- `npm.cmd run test:ui`: 33 PASS groups, exit 0, including six distinct offers, product pricing/navigation/purchases, Hero autoplay/fade/drag/swipe/keyboard/reduced motion, bundles and shopping persistence.
- `npm.cmd run lint`: exit 0.
- `npm.cmd run build`: exit 0. Existing nonblocking >500 kB chunk warning remains; main JavaScript 698.12 kB (208.50 kB gzip).
- `git diff --check`: exit 0. Baseline hashes distinguish this phase's 11 created and 3 modified files from pre-existing changes; no files deleted.
- Reference HTML SHA-256 remains `9D7DC712913D8D0C2C206647EF01C548FF7F80372B039E676FADC11D9715F3AF`.

Tests use isolated Axios fixtures; responsive assertions cover 320/375/390/428/768/1024/1440px using JSDOM and CSS parsing, not browser screenshots or physical devices. All existing assertions were preserved; Dashboard assertions were extended to require the implemented page and verified GET rather than its former placeholder.

No per-offer activation, section activation, standalone details endpoint or bulk operation is available. Public visibility cannot be determined accurately from the exposed admin DTO alone. Cross-tab changes can invalidate a previously loaded insertion/move bound; server validation and required refresh handle these conflicts without automatic mutation replay. No live production write is attempted.
