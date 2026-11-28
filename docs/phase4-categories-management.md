# Phase 4 — Categories Management

Routes: `/admin/categories` and `/superadmin/categories` within the existing
DashboardLayout, AuthProvider and role guards. Customer access remains denied.
No backend, database, migrations, Azure, Products Management or storefront code
was changed. No live mutations are executed during verification.

## Verified API availability

Source inspected read-only: Admin/Customer CategoriesController, ICategoryService,
CategoryService, ICategoryRepository, CategoryRepository, CategoryRequest,
CategoryCreateFormRequest, CategoryUpdateRequest, CategoryResponse, Category,
Product, Brand, ApplicationDbContext, its migration/snapshot, ProductResponse,
ImageReferences, MediaUrl, BlobFileServices, CategorySvgSanitizer and MediaController.

All management endpoints below require **Admin or SuperAdmin**, as enforced by
the existing controller. Responses use the centralized ServiceResult envelope.

| Operation | Exact method/path | Request contract | Response data | Integration |
| --- | --- | --- | --- | --- |
| Complete category list | GET `/api/Admin/Categories/GetAll` | None | `List<CategoryResponse>` | Implemented; exact 404 `Category is empty` becomes empty list |
| Details | GET `/api/Admin/Categories/GetById/{id}` | Numeric Int32 ID | `CategoryResponse` | Implemented for viewing and editing |
| Create without icon | POST `/api/Admin/Categories/Create` | JSON `CategoryRequest`: Name | String | Implemented when no icon is selected |
| Create with icon | POST `/api/Admin/Categories/CreateWithIcon` | Multipart `CategoryCreateFormRequest`: Name, optional Icon | String | Implemented when an icon is selected |
| Rename | PUT `/api/Admin/Categories/Update/{id}` | JSON `CategoryRequest`: Name | String | Implemented for name-only edits; Icon is absent from this DTO and preserved |
| Partial/icon edit | PATCH `/api/Admin/Categories/Update/{id}` | Multipart `CategoryUpdateRequest`: optional Name, optional Icon, RemoveIcon bool | String | Implemented for icon replacement/removal, optionally with a changed name |
| Delete | DELETE `/api/Admin/Categories/Delete/{id}` | Numeric category ID | String | Verified but deliberately disabled, per explicit user decision about cascade safety |
| Sanitized SVG display | GET `/api/Media/svg/categories/{file}.svg` | Existing IconUrl | SVG bytes, not ServiceResult | Used through img/centralized URL resolver; anonymous existing media route |

CategoryResponse exposes **Id, Name, IconUrl only**. There is no description,
product count, related product IDs or brand IDs in the category DTO. No such
values, fields, statistics or filters are fabricated. No server-side filtering
or pagination parameters are exposed by GetAll; search is explicitly client-side
over its complete collection. Numeric IDs remain numeric; duplicate/malformed
collections fail validation instead of silently losing records.

## Update semantics

Forms fetch existing details before editing. Unchanged names are not sent in
multipart requests. Icon replacement sends Icon; explicit removal sends
RemoveIcon=true. These fields are mutually exclusive. A name-only PUT contains
only Name and preserves the saved icon through the existing service mapping.
Known no-op edits produce a local "No changes to save" message without a request.
There are no product/brand association fields in the category form or requests.

Name is required/nonblank; no artificial maximum length is added because the
Category request/model does not declare one. Multipart service validation rejects
blank supplied Name and simultaneous Icon plus RemoveIcon. The JSON create/PUT
paths have weaker explicit service validation, so the same nonblank UI validation
is applied consistently before either request.

## Icon upload, rendering and cleanup

- Verified category formats: PNG, JPG/JPEG, WebP, and safe static SVG, nonempty,
  maximum **2 MiB**. GIF is not supported for categories.
- Raster preflight checks extension, MIME and signature against backend rules.
  SVG preflight checks well-formed namespaced XML, the static element/attribute
  profile, absence of script/CSS/external references, local gradient references,
  and structural limits. This is an early check, **not a replacement for the
  backend sanitizer**; the backend additionally validates scalar/path/numeric
  budgets and reconstructs the XML before storage and again when serving it.
- SVG uploads remain original multipart files for authoritative sanitization.
  The frontend never inserts uploaded/downloaded SVG markup into HTML, and never
  uses object/embed or bypasses the sanitized API media path for stored SVGs.
- Selected valid files use img/object-URL previews with contain sizing. URLs are
  revoked on replacement, discard and unmount. Invalid files have no preview.
- Existing icons reuse adaptCategory/resolveAssetUrl. Raster images use approved
  Blob URLs; SVGs retain the API origin and sanitizing media endpoint. Missing,
  rejected or failed URLs use the existing two-tone CategoryIcon fallback.
- Upload/replacement/removal refreshes from the server after success. Failed
  operations preserve the name, file and existing icon rather than optimistically
  updating the list. Uncertain mutation results block further writes until a
  successful reload; failed reloads do not unlock them. There are no retries or
  request replays. Centralized JWT, 401 handling and AbortController are retained.
- CategoryService saves the new reference before releasing the previous icon.
  Failed saves compensate new uploads; cleanup checks shared image references
  and retains a file if reference checking/cleanup fails. The shared HTTP client
  exposes no upload progress callback, so submission shows a real saving state
  without an invented percentage.

## Deletion and relationships — user-approved restriction

The actual initial migration and current snapshot configure **Products → Category
ON DELETE CASCADE**. CategoryRepository.RemoveAsync deletes the category inside
the ordering transaction; CategoryService does **not** reject categories merely
because they contain products. BrandCategories join rows also cascade on category
deletion. Brands themselves are not deleted by the join cascade. Some other
relationships (e.g. category-referencing bundles and ordered products) can cause
database rejection, but this is not a general safety guarantee.

On caught database conflicts the service returns 409 CATEGORY_DELETE_CONFLICT
and does not delete the icon. Successful deletion releases only the category
icon through reference-aware cleanup; it must not be represented as a safely
guarded, empty-category-only operation.

The user explicitly chose **"Disable unsafe deletion"** after reviewing this
finding. Accordingly row delete controls are disabled with a visible explanation,
the frontend service exposes no delete method, and no DELETE is sent. Tests
verify this for both roles. No invented usage endpoint, false zero product count,
guessed association or simulated deletion was introduced. Safe deletion remains a
backend-contract limitation; implementing it would require separate approval
outside this frontend-only phase.

## Verification coverage

Local Axios-adapter tests cover verified paths, JSON/multipart routing, DTOs,
numeric IDs, field omission, MIME/signature/size validation, safe/unsafe SVG,
empty/error responses, cancellation, no retries and disabled deletion.
Protected full-app tests cover both roles, Customer denial, loading, scoped
errors/retry, search/details, failed image fallback, creation/rename/replacement/
removal, preservation after failure, duplicate prevention, preview cleanup and
uncertain outcomes. Responsive CSS tests cover 320, 375, 390, 428, 768, 1024 and
1440px. Existing Products, Overview, Dashboard, authentication and storefront
regression suites remain intact; only Categories' obsolete placeholder assertion
is replaced with an assertion for the implemented page.
