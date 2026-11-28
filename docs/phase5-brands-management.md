# Phase 5 — Brands Management

Routes: `/admin/brands` and `/superadmin/brands`. Existing AuthProvider, role guards,
DashboardLayout, navigation and shared Modal are reused. Customer access is denied.
Public storefront, Products/Categories Management, API client and existing shared
adapters remain unchanged. No dependencies or live database mutations are added.

## Verified API audit

Read-only inspection covered Admin/Customer BrandsController, IBrandService,
BrandService, IBrandRepository, BrandRepository, BrandRequest, BrandUpdateRequest,
BrandResponse/BrandDetailsResponse/BrandCategoryResponse, Brand and Product models,
ApplicationDbContext/snapshot, ProductService/Repository, shopping services and
repositories, BlobFileServices, MediaUrl and the existing image-reference rules.
There is no separate BrandCategory entity: BrandCategories is the configured
many-to-many join with composite BrandId/CategoryId key.

All management routes below require **Admin or SuperAdmin**. Data is normalized
through the existing ServiceResult/Axios client; only existing routes are used.

| Operation | Exact method/path | Request DTO/body | Response data | Availability |
| --- | --- | --- | --- | --- |
| Complete administrative list | GET `/api/Admin/Brands/GetAll` | None | `List<BrandResponse>` | Implemented, includes active and inactive brands |
| Details | GET `/api/Admin/Brands/GetById/{id}` | Numeric ID | `BrandDetailsResponse` | Implemented for view and edit |
| Create | POST `/api/Admin/Brands/Create` | Multipart `BrandRequest` | `BrandDetailsResponse` | Implemented, even without a logo; no JSON create endpoint |
| Partial update | PATCH `/api/Admin/Brands/Update/{id}` | Multipart `BrandUpdateRequest` | `BrandDetailsResponse` | Implemented for name/logo/category edits |
| Enable | PATCH `/api/Admin/Brands/Enable/{id}` | No body | String | Implemented with explicit confirmation |
| Disable | PATCH `/api/Admin/Brands/Disable/{id}` | No body | String | Implemented with explicit impact confirmation |
| Delete | DELETE `/api/Admin/Brands/Remove/{id}` | No body | String | Exists, intentionally disabled because relationships would be changed |
| Category choices/names | GET `/api/Admin/Categories/GetAll` | None | `List<CategoryResponse>` | Reuses the unchanged admin category service, GET only |
| Remove logo | None | No RemoveLogo/ClearLogo property or endpoint | None | Not supported; no fake removal UI |
| Description / product count | None in administrative DTO | None | None | Not fabricated |
| Administrative server filtering/pagination | None on GetAll | None | None | Client-side name/status/category filters use the complete collection |

BrandResponse: Id, Name, LogoUrl, IsActive, CategoryIds. BrandDetailsResponse adds
Categories with Id and Name. The existing adaptBrand and centralized asset resolver
are reused; the small administrative wrapper validates duplicate IDs and exact
agreement between detail category names/IDs. No product totals are inferred from
the public paginated/active-only brand-products route.

BrandRequest: required Name (maximum 100), optional Logo, IsActive (default true),
optional CategoryIds. BrandUpdateRequest: nullable Name (maximum 100), optional
Logo, nullable IsActive, optional CategoryIds, ClearCategories. Service names are
trimmed; the database has a case-insensitive unique Name index. Duplicate-name
conflicts are shown using the actual BRAND_NAME_EXISTS response. An unchanged
legacy name is not silently rewritten during an unrelated edit.

## Category association semantics

- Creation sends repeated numeric CategoryIds when selected. Category assignment
  is optional. No Category record is modified.
- Omitting CategoryIds/ClearCategories on PATCH preserves all current links.
- A changed nonempty selection sends the **complete replacement list** using
  repeated CategoryIds fields, not an assumed incremental add/remove endpoint.
- Explicitly clearing all selections requires an additional form acknowledgement
  and sends only ClearCategories=true, never alongside nonempty CategoryIds.
- The edit form starts from fresh detail IDs/names, including associations not
  present in a separate category lookup. A loading/failed category lookup disables
  association editing while preserving existing IDs and allowing unrelated edits.
- Unchanged sets are compared without depending on ordering; unrelated edits never
  send associations. The backend validates that every supplied category exists.

## Logo capabilities and cleanup

Verified logo formats are PNG, JPEG, GIF (GIF87a/GIF89a) and WebP, nonempty and at
most **2 MiB**. SVG is rejected for brands even though Categories support safe SVG.
Preflight checks match extension, MIME, size and signature. Valid selections use
img/object-URL previews; URLs are revoked on discard, replacement and unmount.
Original colors, transparency and proportions are preserved with object-fit contain.
Existing media uses the centralized approved Blob URL resolver and a neutral
ImageOff fallback; no text/emoji is presented as an authentic logo.

Logo replacement is supported; **saved-logo removal is not exposed by the DTO or
controller**. Discarding a newly selected file only restores the current saved-logo
choice and never sends a removal field. SaveAsync uploads the replacement, commits
the new reference, then performs reference-aware cleanup of the old logo. Failed
saves compensate unreferenced new uploads; cleanup failures do not falsely mark
committed saves as failed. No upload percentage is fabricated because the shared
client does not expose a progress callback; the form shows a saving state.

## Activation and public visibility

Enable/Disable changes only Brand.IsActive. It does not delete products, rewrite
Product.BrandId or modify BrandCategories. Editing an existing brand does not
expose an unchecked status-change path: the form omits IsActive, directing users
to the confirmed activation flow. Creating an initially inactive brand is allowed
by BrandRequest and is supported separately.

The existing public GET `/api/Customer/Brands/GetAll` is active-only. Public
`GetById/{id}` and `GetProducts/{id}?page=1` return 404 for inactive/missing brands.
The latter filters active products and active categories and uses fixed 20-item
paging. These public endpoints are inspected for impact, not added as management
statistics calls.

General ProductRepository.GetAll/GetById has **no brand-active filter**. Disabling
must therefore not be presented as hiding every product from the storefront or as
a global purchase lock. The confirmation explicitly states this limit. Existing
cart/wishlist/order data is not rewritten by SetActiveAsync. No shopping/business
logic is changed in this phase.

## Product relationship safety and disabled deletion

The model/snapshot configures nullable Product.BrandId with **ON DELETE SET NULL**,
not product cascade deletion. Removing a brand would preserve Product/Category
records but clear product brand links and cascade-remove that brand's BrandCategories
join rows. Per this phase's explicit safety rule, Delete remains disabled with a
visible explanation. No delete method/DELETE request or invented reassignment is
exposed. The backend's existing deletion cleanup behavior is audited but not run.

## Reliability and verification

List, details and category lookup have independent cancellable reads. Empty arrays
remain empty; errors never become mock/fallback brands or misleading zero totals.
Mutations are not optimistic and are not retried/replayed. Successful responses
trigger an authoritative list reload. Failures preserve drafts, files and selected
associations. Uncertain mutation outcomes block further writes until a successful
reload; a failed reload does not unlock the page. JWT and 401 handling remain in
the centralized client/AuthProvider.

Local Axios-adapter unit/full-app tests cover fields, strict mappings, multipart
encoding, preserved/replaced/cleared associations, logo validation/previews, create
and update failures, enable/disable confirmation and failures, no optimistic status,
no unintended product/category mutation endpoints, role protection, loading/error/
empty states, cancellation and disabled deletion. CSS tests cover 320, 375, 390,
428, 768, 1024 and 1440px. All previous regression suites remain intact; only the
obsolete Brands placeholder expectation is updated for the implemented page.

No Backend files, database records/schema, migrations or Azure resources changed.
All automated mutation tests use local adapters; no authenticated live Azure
create/update/activation/delete operations are executed.
