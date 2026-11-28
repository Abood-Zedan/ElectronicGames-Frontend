# Phase 8 — Bundles Management

## Backend source audit

Inspected read-only in the sibling `ElectronicGames` project:

- `ElectronicGames.PL/Areas/{Admin,Customer}/Controllers/BundlesController.cs`.
- `ElectronicGames.BLL/Services/{Classes/BundleService.cs,Interface/IBundleService.cs,Common/BundlePresentation.cs,Common/ProductPricing.cs}`.
- `ElectronicGames.DAL/Repository/{Classes/BundleRepository.cs,Interface/IBundleRepository.cs}` and `Utils/BundleQueries.cs`.
- `ElectronicGames.DAL/Models/{Bundle,BundleImage,OrderBundleItem}.cs`, `Data/BundleConfiguration.cs` and the existing AddBundles migration relationship definitions.
- `ElectronicGames.DAL/Dto/Requests/{BundleRequest,AddBundleImagesRequest}.cs` and `Dto/Responses/BundleResponse.cs`.
- `ElectronicGames.PL/ModelBinding/{BundleItemsModelBinder,BundleItemsModelBinderProvider}.cs`.
- File service interface, legacy implementation, registered BlobFileServices, `ServiceExtensions.cs`, and `ImageReferences.cs`.
- Existing Product/Category DTOs, repositories and services; completed Dashboard architecture, Axios client, public bundle adapter/service/components and asset resolver.

No backend source, database record, migration, Azure configuration or resource was modified. All tests use isolated transport fixtures; no live mutation was executed.

## API availability

Admin prefix: `/api/Admin/Bundles`. All Admin operations require JWT and **Admin or SuperAdmin**. Responses use the existing `ServiceResult<T>` envelope normalized by the central Axios client.

| Method / suffix | Request | Response T | Validation and actual behavior | Phase 8 usage |
| --- | --- | --- | --- | --- |
| GET `GetAll` | `BundleFilterRequest`: PageNumber, PageSize, Search, CategoryId, Availability | `PagedResult<BundleDetailsResponse>` | PageNumber >=1, PageSize 1–20, page offset within Int32; positive optional category; enum Available=1/ComingSoon=2. Name search; newest CreatedAt then Id. | Every 20-row page loaded, validated and combined before local filters/display pagination. |
| GET `GetById/{id:int}` | Numeric bundle ID | `BundleDetailsResponse` | Admin can read inactive, expired or unavailable bundles; missing => 404 BUNDLE_NOT_FOUND. Includes secondary images and components. | Fresh view/edit details. |
| POST `Create` | Multipart `BundleRequest` | `BundleDetailsResponse` | Required valid name/category/positive Price/two distinct products; images optional; creation IsActive boolean. See detailed validation below. | Complete creation form. |
| PATCH `Update/{id:int}` | Multipart `BundleUpdateRequest` | `BundleDetailsResponse` | Omitted fields preserve values. Supplied Items replaces the complete selection. SubImages append. IsActive is not in this request DTO. | Changed fields only; explicit component replacement. |
| PATCH `Enable/{id:int}` | No body | `BundleDetailsResponse` | Category must be active; valid active components in active categories; expiry must be future or null. Zero stock is allowed. | Confirmation, actual response, fresh detail/list reads. |
| PATCH `Disable/{id:int}` | No body | `BundleDetailsResponse` | Sets stored flag false/reason Disabled; effective reason may still be Expired because expiry is checked first. | Confirmation explains public visibility and retained account entries. |
| DELETE `Remove/{id:int}` | No body | string | Serializable transaction deletes bundle; components, gallery and account cart/wishlist entries cascade. Products and independent historical order snapshots survive. Media cleaned only when unreferenced. | Irreversible deletion confirmation plus acknowledgement of cart/wishlist removal. |
| POST `{bundleId:int}/images` | Multipart `AddBundleImagesRequest.Images` | `BundleDetailsResponse` | At least one valid raster image; appends secondary images. | Audited; UI instead uses the existing Create/Update SubImages append contract. No duplicate upload service. |
| DELETE `{bundleId:int}/images/{imageId:int}` | Numeric bundle and saved secondary-image IDs | string | Checks ownership of image in bundle; missing => BUNDLE_IMAGE_NOT_FOUND; commits removal before reference-aware cleanup. | Confirmed secondary-image removal from details. |

Public prefix `/api/Customer/Bundles`: anonymous GET `GetAll` (BundleFilterRequest), GET `GetById/{id:int}`, and GET `Home`. Public reads require stored active, unexpired, active category, at least two live active products in active categories. Home additionally requires ShowOnHome and sorts DisplayOrder/Id. Zero stock produces ComingSoon and does not itself remove the bundle from listings. Public APIs are not used for Dashboard management; the existing public frontend remains unchanged.

## Requests and validation

`BundleRequest`: Name, Description, Price, CategoryId, optional Image/SubImages, Items, IsActive, ShowOnHome, DisplayOrder, optional ExpiryDate.

`BundleUpdateRequest`: nullable Name/Description/Price/CategoryId, optional Image/SubImages, RemoveImage, nullable Items/ShowOnHome/DisplayOrder/ExpiryDate, ClearExpiryDate. No IsActive, Discount, Quantity, BrandId, Version precondition or product-update fields exist here.

Backend validation in `BundleService.SaveAsync`:

- Name trimmed, 1–200 UTF-16 characters; Description trimmed, max 4000 (empty allowed).
- Price >0 and <=9999999999999999.99, at most two decimal places; DisplayOrder nonnegative Int32; CategoryId positive. New/changed category and activation require an existing active category.
- At least two distinct positive ProductIds with positive Int32 quantities. Missing, deleted or inactive products and products in inactive categories are rejected whenever Items is supplied. Insufficient stock does **not** reject saving; it affects availability.
- RemoveImage and Image are mutually exclusive. ClearExpiryDate and ExpiryDate are mutually exclusive.
- Bundle image validation requires 12 bytes–5 MiB, matching extension/MIME and PNG/JPEG/WebP signature. SVG/GIF/HTML/mismatched content are rejected. Blob storage repeats its raster validation.
- Items binder accepts one JSON array, repeated JSON objects or indexed form fields. This UI sends one `Items` JSON array with `{ProductId,Quantity}` objects, using the verified binder. Omitting Items on updates leaves it null/preserved.

Form price values remain decimal strings in FormData; BigInt cents checks validate limits and equivalence without Number conversion. Inputs do not implement a separate pricing formula. Responses beyond safe JavaScript cent precision fail explicitly instead of showing invented rounded financial values. A malformed mutation response is treated as an uncertain outcome.

## Pricing, stock and effective activation

Backend `BundlePresentation.ToResponse` supplies all displayed prices and quantities:

- Price is the saved bundle selling price. There is **no independent bundle discount field**, so none is editable/sent/fabricated.
- IndividualTotal sums each component's **discounted** product unit price times required quantity, using existing `ProductPricing.TryGetUnitPrice` and decimal rounding AwayFromZero to two places. It becomes null for deleted/invalid products or overflow.
- Savings is IndividualTotal minus Price only when IndividualTotal > Price; otherwise null. The UI displays the actual nullable value and does not invent zero or an extra percentage. Individual purchase total is not described as an undiscounted original retail price.
- Stock is min(floor(max(0, product.Quantity)/required quantity)), but only while otherwise eligible. The UI does not reproduce that formula: it uses AvailableQuantity from the bundle response.
- Expired, disabled, inactive-category, missing/deleted product, or inactive product/category reasons make stock zero and Availability Unavailable. Eligible zero stock => ComingSoon; positive stock => Available. No Low Stock threshold exists.
- Response IsActive is **effective eligibility**, computed from the unavailability reason, not an independently exposed stored flag. UI labels say "Effective activation" and show DeactivationReason. A reason can prevent Enable until repaired, even when the stored flag had been true.

The Admin Availability query only checks component stock, not all effective eligibility conditions. For example, it may match a disabled bundle that is returned as Unavailable. To avoid misleading filters, this page loads the complete Admin collection and filters the actual returned Availability locally. Name/category/activation filtering and 20-row display pagination are also explicitly client-side. Failed or inconsistent later pages never become a partial total.

## Component and update integrity

New bundles load real product/category choices through the existing Admin product service. Duplicate choices are disabled, IDs/quantities validated, and missing/deleted choices cannot be submitted as a changed component selection. Zero-stock products remain selectable because the backend permits ComingSoon bundles. Product stock, CategoryId and BrandId are never mutated.

**Missing eligibility fields:** Admin ProductResponse omits Status and CategoryId/category status; CategoryResponse omits Status. Public Product APIs reuse the same unfiltered source and do not solve this. The frontend cannot reliably prefilter inactive products/categories. Controls disclose this limitation; the backend remains the eligibility authority and its rejection is displayed without dropping the draft. No missing status is fabricated as Active. Existing deleted component links remain visible and can be preserved during unrelated edits.

Editing defaults to preserving the complete saved component list. An explicit "Replace the complete component selection" checkbox enables component editing; changed Items sends the full replacement, not incremental additions/removals. Unchanged/reordered selections are omitted. Category, expiry, activation and images are omitted when unchanged; a saved expiry with seconds/milliseconds or a different offset is not silently rewritten by the editor. ClearExpiryDate is sent only for intentional removal.

The server increments Version for changes to components/name/description/price/category/main image. Home/display/expiry/secondary-image changes do not follow the same version increment condition. It may automatically deactivate an invalid/expired active bundle; repairing it does not automatically reactivate it. This UI always refreshes the response and does not simulate acknowledgement or cart synchronization.

Updates/activation use serializable transactions, but the API accepts no expected Version. Concurrent-edit lost-update protection cannot be guaranteed by this frontend. BUNDLE_CONFLICT and ambiguous outcomes block more writes until successful reload; no automatic mutation retry/replay is introduced.

## Images, deletion and historical orders

Main image upload/replacement uses Image. Removal uses RemoveImage=true without Image. Omitted files preserve saved values. Selected files have previews and discard controls, with object URLs released; saved gallery entries are not silently removed by an update. Secondary images append through SubImages and are removed only with a separate confirmed saved-ID DELETE.

All returned URLs pass through the existing centralized resolver, then shared ProductImage fallback/contain behavior. No asset was downloaded, recreated or recolored for this phase.

Registered BlobFileServices writes generated keys under `bundles/`. Upload failures are compensated; replacement/deletion cleanup runs after SQL commit and checks ImageReferences across live entities and historical OrderBundleItems/OrderBundleComponents before removing a blob. Cleanup failures are logged rather than causing a fake frontend rollback.

Bundle deletion cascades BundleItems, BundleImages, CartBundles and WishlistBundles. It does not delete products, change stock, or delete OrderBundleItems: historical bundle lines have no FK to the current bundle, and retain saved names, versions, prices, quantities and components. The UI explicitly warns about account cart/wishlist cascade and requires acknowledgement. No historical order calculation or frontend stock restoration is performed.

## UI and reliability

Both protected Dashboard roots use the same page, existing layout/sidebar/header/AuthProvider and central Axios client. Customers remain denied. Scoped `bundle-management-*`, `bundle-component-*`, `managed-bundle-*` styles preserve Navy/Coral and do not alter previous sections or storefront styling.

Loading skeletons, honest empty/no-match states, retry controls and independent choice failures are included. Details remain visible when live product lookup fails. Unrelated edits can preserve saved category/components while choice requests fail. Form drafts and actual validation messages survive known failures.

Mutation locks prevent duplicates; modal closing is blocked while saving. Success refreshes list and fresh details. Unknown/conflicting outcomes disable further form submissions and page writes until the collection successfully reloads. Failed reloads do not unlock. The new conflict regression found and fixed a direct-submit bypass of the disabled Save button; the assertion was retained.

## File manifest

Added:

- `src/adapters/adminBundleAdapter.js`
- `src/services/adminBundleService.js`
- `src/utils/bundleManagement.js`
- `src/pages/dashboard/BundlesManagementPage.jsx`
- `src/components/dashboard/BundleComponentSelector.jsx`
- `src/components/dashboard/BundleManagementForm.jsx`
- `src/components/dashboard/ManagedBundleDetails.jsx`
- `src/components/dashboard/BundleManagementConfirmation.jsx`
- `src/styles/dashboard/bundle-management.css`
- `tests/fixtures/adminBundles.js`
- `tests/bundle-management.test.js`
- `tests/bundle-management-ui.test.js`
- `tests/bundle-management-layout.test.js`
- `docs/phase8-bundles-management.md`

Modified:

- `src/App.jsx`: create/inject the Admin bundle service through the existing client.
- `src/components/dashboard/DashboardLayout.jsx`: replace the Bundles placeholder with the shared management page, injecting the existing product service for choices.
- `tests/dashboard-ui.test.js`: require the implemented Bundles heading/container; fixture PageSize follows the actual request (Overview=1, management=20). Deep-link login still requires exactly one Login and now additionally requires the exact authenticated bundle GET. All existing test cases, role restrictions, navigation, Bundles visibility, logout and storefront isolation assertions remain.
- `tests/dashboard-overview-ui.test.js`: the existing cancellation test still navigates to Bundles and verifies all departed Overview requests are aborted and late data cannot restore that page. Only the outdated target-page fixture/placeholder expectation changes to the actual Bundles empty page; an additional assertion verifies its new read is not canceled. No cancellation or authorization assertion is removed.

No formatter, dependency installation or unrelated refactoring was performed. The working tree contains earlier changes; this manifest covers Phase 8 only.

## Verification boundaries

Tests use local DTO fixtures through the real centralized Axios client, never production writes or runtime mock fallbacks. Layout CSS checks cover 320, 375, 390, 428, 768, 1024 and 1440px; JSDOM tests component interactions. Browser pixel QA and authenticated live Azure mutations were not performed. Backend, database, migrations, Azure resources, existing storefront, Cart/Checkout logic and reference HTML remain untouched.

## Actual final verification results

- Bundle-specific service/adapter/validation, full-App UI and layout checks: **35 passed, 0 failed**.
- Dashboard foundation UI checks: **8 passed, 0 failed**.
- Focused Overview UI regression: **9 passed, 0 failed**.
- Final complete unit/layout suite, run serially: **359 passed, 0 failed, 0 skipped**. Includes all the groups above and every previous management, auth and shopping regression.
- Authentication interaction suite: **31 PASS groups**, exit 0, including StrictMode expiry and Web Locks scenarios.
- Storefront interaction suite: **33 PASS groups**, exit 0, including public bundle details/pricing, guest bundle wishlist/cart, carousels and persistence.
- ESLint: passed, exit 0.
- Production build: passed, exit 0. Main JS is 661.91 kB minified (200.54 kB gzip); Vite retains its non-blocking >500 kB chunk warning.
- `git diff --check`: passed.
- `reference-homepage.html` SHA256 remains `9D7DC712913D8D0C2C206647EF01C548FF7F80372B039E676FADC11D9715F3AF`.

Source file hashes compared against the start of Phase 8 confirm **14 added files, 4 modified files, no deletions**, exactly as listed in the manifest. Earlier dirty working-tree changes were preserved. The first complete run identified the obsolete Overview-to-Bundles placeholder expectation; it was corrected without removing the cancellation assertions, and the complete suite was rerun successfully.

Remaining contract limits: missing product/category activation fields prevent reliable frontend eligibility prefiltering; no editable independent bundle discount exists; Admin stock filters do not express full effective availability; all-page reads lack snapshot tokens; update requests lack an expected Version condition; extreme monetary responses beyond safe JavaScript cent precision are rejected. These limits are documented rather than replaced with invented fields or backend changes.
