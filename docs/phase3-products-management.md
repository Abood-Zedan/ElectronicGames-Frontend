# Phase 3: Products Management

Backend source was inspected read-only: Admin ProductsController, IProductService,
ProductService, IProductRepository, ProductRepository, ProductRequest,
ProductUpdateRequest, ProductResponse, Product/ProductImage, ProductPricing,
ProductImageValidation, category/brand controllers, services and DTOs.

All paths below are relative to the configured API base. All require Admin or
SuperAdmin, enforced by the existing controller authorization. No live mutations
are performed by implementation or automated verification.

| Operation | Method and exact path | Request | Response data (ServiceResult envelope) | Availability/UI |
| --- | --- | --- | --- | --- |
| Complete product list | GET `/api/Admin/Products/GetAll` | None | `List<ProductResponse>` | Implemented; exact 404 `Products is empty` becomes empty list |
| Product details/images/stock | GET `/api/Admin/Products/GetById/{id}` | Numeric product ID | `ProductResponse` | Implemented; details fetched before editing |
| Create | POST `/api/Admin/Products/Create` | Multipart `ProductRequest` | String | Implemented |
| Partial update / stock | PATCH `/api/Admin/Products/Update/{id}` | Multipart `ProductUpdateRequest` | String | Implemented; only changed fields and main-image replacement sent |
| Delete | DELETE `/api/Admin/Products/Remove/{id}` | Numeric product ID | String | Implemented with explicit confirmation |
| Append sub-images | POST `/api/Admin/Products/{productId}/images` | Repeated multipart `images` files (`IFormFileCollection`) | String | Dedicated Add images dialog; refreshes details and catalog after success |
| Individual image deletion | DELETE `/api/Admin/Products/images/{imageId}` | Numeric ProductImage ID | String | Exposed but unusable from current read DTO; no deletion UI or guessed ID |
| Category choices | GET `/api/Admin/Categories/GetAll` | None | `List<CategoryResponse>` | Implemented; exact 404 `Category is empty` becomes empty list |
| Brand choices/names | GET `/api/Admin/Brands/GetAll` | None | `List<BrandResponse>` | Implemented; only active brands can be newly selected |
| Server search/filter/pagination | None | None | None | Not exposed; clearly labeled client-side filters use the complete product list |
| Separate stock adjustment | None | None | None | Not exposed; quantity is updated through PATCH |
| Remove main image | None | None | None | Not exposed; replacement supported through PATCH |

## Contracts and mapping

ProductResponse exposes Id, BrandId (nullable), Name, Description, Price, Discount,
Quantity, Condition (1 New / 2 Used), MainImageUrl and SubImagesUrl (strings).
Reuse adaptProduct, sellingPrice and centralized resolveAssetUrl. Final price
matches ProductPricing decimal rounding to two places, midpoint away from zero.
ILS formatting uses existing money(). Availability is derived only from Quantity
greater than zero; no arbitrary low-stock threshold is introduced.

ProductRequest: Name, Description, Price, Discount, Quantity, Condition, MainImage,
SubImages, CategoryId, nullable BrandId. Form requires name, description, main
image and a valid category. Defaults to New, zero discount/quantity. Prices and
discounts use decimal strings (up to two fractional digits, matching database
decimal(18,2)); discount 0–100, quantity nonnegative Int32.

ProductUpdateRequest makes these fields optional and adds ClearBrand. Unchanged
values are omitted, including the unknown existing CategoryId. Choosing a
category explicitly sends CategoryId. Clearing a known brand sends ClearBrand,
never together with BrandId. Existing inactive/missing brand IDs are preserved
unless explicitly changed. Category and brand loading failures are independent
of product listing; create requires available categories.

## Known response limitations

- ProductResponse does **not** expose CategoryId/category name. Category is marked
  as not provided in the table/details. Edit cannot preselect it; leaving the
  explicit category selection unchanged preserves the saved relationship.
  A brand's CategoryIds must not be treated as a product's category.
- ProductImage.Id exists in the model, but ProductResponse exposes only URLs.
  URLs/filenames/array offsets are not image IDs. Existing sub-image deletion is
  intentionally unavailable. Existing images can be viewed and new ones appended.
- No independently published availability flag or historical stock data exists.
- GetAll is unpaginated; no artificial server paging or complete-database search
  claim is made for incomplete data. Current client filters cover the full GET.
- The shared JS price adapter rejects prices outside safe cent precision rather
  than displaying inaccurate amounts; this limitation predates this phase.

## Image and mutation handling

Browser checks mirror ProductImageValidation: nonempty files up to 5 MiB,
extension and MIME matching PNG/JPEG/WebP, and corresponding header signatures.
The backend remains authoritative. Main-image replacement uses multipart PATCH;
additional sub-images use the dedicated multipart POST. General edits send fields and main-image changes only; attempts to append sub-images through the edit helper are rejected. Initial gallery images on creation remain in the existing Create multipart contract because Create returns no product ID for a safe second upload. Local previews preserve aspect ratio, use object
URLs, and revoke them on replacement/unmount. Existing media uses the centralized
asset allowlist and ProductImage fallback.

### Dedicated sub-image follow-up

Verified again against `ProductsController.AddSubImages`, `ProductService.AddSubImagesAsync`, `RemoveSubImageAsync`, `ProductRepository`, `ProductImageValidation`, `BlobFileServices` and `ProductResponse` (read-only).

- POST `/api/Admin/Products/{productId}/images` binds `IFormFileCollection images`. The frontend repeats the lowercase multipart field `images` and lets the centralized Axios transport provide the boundary. Admin/SuperAdmin authentication and cancellation are preserved.
- The upload returns `ServiceResult<string>` with `Sub images added successfully`, not image IDs, URLs or product data. Confirmed success reloads both the catalog and GET `/api/Admin/Products/GetById/{id}`, opening the fresh saved gallery. A failed refresh retries only the GET, never the upload.
- DELETE `/api/Admin/Products/images/{imageId}` exists, but neither GetAll nor GetById exposes ProductImage IDs; `SubImagesUrl` is a list of strings. Upload does not expose IDs either. Saved-image deletion remains unavailable; no IDs are inferred from URLs, filenames or list positions.
- Upload validates every image with the existing backend PNG/JPEG/WebP signatures, nonempty size and 5 MiB limit, then appends ProductImage records. It does not change main image, product fields or stock. Batch-upload failures attempt cleanup of already uploaded files; persistence failures also attempt cleanup. Reference-aware cleanup retains referenced files and logs failures. This remains best-effort compensation across storage and SQL, not a distributed transaction.
- `RemoveSubImageAsync` would delete the individual image record, then attempt reference-aware blob cleanup; it does not delete the product. No live DELETE or POST was executed during this work.
- The shared picker appends each new selection using functional state updates, clears the native input to allow reselection, supports discarding unsaved files, and revokes preview object URLs. Creation keeps its existing initial-gallery multipart contract; existing-product additions use only the dedicated POST.
- Ambiguous uploads are not retried automatically. Further upload submissions remain blocked until the user closes the dialog and successfully reloads the catalog. Draft selections remain visible after validation/API failures.

ProductService commits deletion before reference-aware file cleanup. Replacement
releases the old main image after persistence; uploads have compensation on
failure. Cleanup may retain files if shared references exist or cleanup fails.
PRODUCT_DELETE_CONFLICT is reported without pretending deletion succeeded.

No optimistic product mutations, automatic retries or request replay are used.
Inputs/files remain after a failed form request. Unknown mutation outcomes block
further mutation controls until a successful catalog reload; failed reloads do
not unlock them. Read and mutation requests use AbortController and centralized
JWT/401 handling. The API client does not expose upload progress callbacks, so
the UI shows a real submission-in-progress state, not a fabricated percentage.
Known no-op edits are blocked locally because ProductService reports zero saved
changes as MEDIA_UNAVAILABLE. An explicit category reassignment cannot be checked
for equality locally because the saved CategoryId is absent from the response.

## Verification

Product service/form tests, protected-app interaction tests and scoped responsive
CSS tests use local test adapters only. They cover contracts, multipart parts,
pricing, image checks, create/edit/delete successes and failures, confirmation,
duplicate prevention, uncertain outcomes, empty/error/loading states, role guards,
and widths 320/375/390/428/768/1024/1440. Existing Dashboard tests retain
authorization, Bundles and Admin Management restrictions; only the old Products
placeholder expectation is updated for the implemented page.

No Backend code, database records/schema, migrations or Azure resources changed.

Dedicated-image follow-up verification: 28 Product Management tests passed;
the complete serial unit/layout suite passed 456 tests, with 0 failures and
0 skipped. ESLint, production build and `git diff --check` passed. The build
retains its nonblocking >500 kB JavaScript chunk warning (702.77 kB, 209.51 kB
gzip). No live image uploads or deletions were performed.

Follow-up files: added `ProductSubImagePicker.jsx` and `ProductSubImagesForm.jsx`
under `src/components/dashboard/`; modified `ProductManagementForm.jsx`,
`src/pages/dashboard/ProductsManagementPage.jsx`, `src/services/adminProductService.js`,
`src/utils/productManagement.js`, `src/styles/dashboard/products.css`, the three
`tests/product-management*.test.js` files, and this document. Other Dashboard
phases, storefront components, backend, database, migrations and Azure were untouched.
