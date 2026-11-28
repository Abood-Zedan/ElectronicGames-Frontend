# Public storefront integration - Phase 2

Completed scope: Products, Categories, Brands, active Hero Banners, active Trending Offers, and Bundles. Phase 3 and authentication/shopping synchronization have not started. No backend, Azure resource or database changes were made. No dependencies were installed or changed during Phase 2. Existing uncommitted changes from earlier work were retained.

## API and component architecture

The approved Axios client remains the only application HTTP transport. API origin, envelopes, errors, JWT opt-in, request deadlines and cancellation remain centralized in src/api/apiClient.js. Services use API-relative routes; adapters resolve images through src/utils/assets.js. Public requests do not attach JWTs. There are no automatic retries.

src/services/publicServices.js composes the six domain services. src/context/PublicCatalogProvider.jsx starts each public collection independently and exposes per-domain loading/data/error/retry state. A failed domain cannot gate the other sections or informational routes. src/hooks/useApiResource.js cancels on unmount, route/request changes and retries; aborted or late responses cannot replace current data. Manual retry reloads only the relevant domain.

src/components/ui/ApiState.jsx reuses existing empty/error styles and accepts the existing ProductGrid skeletons. Homepage section order, card classes, section capacity (8 featured, 6 offers, 8 arrivals when supported), palette and carousel engines remain intact. Brand/category records and IDs now come from the API. Static approved category drawings remain decorative when a category has no uploaded icon. Missing product images use the existing honest image-unavailable treatment, never a demo product image. Missing brand logos leave the actual brand name visible.

Product detail and bundle detail routes fetch their own records and do not depend on a successful collection request. Brand details fetch the server's categories; brand-filtered catalog views use the paged Brand Products endpoint. Bundle listing and brand products expose Previous/Next controls using server pagination, so later records are accessible.

## Confirmed endpoints and integration

All paths below are relative to VITE_API_BASE_URL and use GET only.

| Endpoint | Service function | Use/status |
|---|---|---|
| api/customer/Products/GetAll | productService.getProducts | Featured collection, catalog, search, guest read-only lookup; integrated |
| api/customer/Products/GetById/{id} | productService.getProduct | Direct product detail; saved unresolved numeric lookup; integrated |
| api/customer/Categories/GetAll | categoryService.getCategories | Homepage carousel, navigation, catalog filters; integrated |
| api/customer/Categories/GetById/{id} | categoryService.getCategory | Tested detail service, available to callers; no new category-detail page invented |
| api/customer/Brands/GetAll | brandService.getBrands | Homepage carousel, brand directory, filters and product brand-name enrichment; integrated |
| api/customer/Brands/GetById/{id} | brandService.getBrand | Brand detail and its real category relationships; integrated |
| api/customer/Brands/GetProducts/{id}?page=1 | brandService.getBrandProducts | Brand catalog, backend page size and totals; integrated |
| api/customer/Banners/Active | bannerService.getBanners | Independent active Hero slides; integrated |
| api/customer/TrendingOffers/Active | trendingOfferService.getOffers | Independent offer collection; homepage first 6 distinct product IDs; integrated |
| api/customer/Bundles/Home | bundleService.getHomeBundles | Independent homepage bundle collection; integrated |
| api/customer/Bundles/GetAll?PageNumber=1&PageSize=12 | bundleService.getBundles | Paged bundle listing; integrated |
| api/customer/Bundles/GetById/{id} | bundleService.getBundle | Direct bundle detail and saved bundle lookup; integrated |

Bundle service also passes the confirmed optional Search, CategoryId and Availability filters. No new endpoint or request field was introduced. Route IDs must be positive safe numeric integers; arbitrary demo slugs are rejected before transport.

Only Products GetAll's exact 404/errorCode "Products is empty" and Categories GetAll's exact 404/errorCode "Category is empty" become empty lists. Other 404s and all other failures remain errors. Collections require arrays; paged collections retain items, page, pageSize, totalCount and supplied pagination flags. Duplicate IDs inside a collection are collapsed rather than repeated in a section.

## DTO mappings

| Backend DTO fields | Frontend model and behavior |
|---|---|
| ProductResponse.id, brandId | Numeric id and nullable brandId; brand name joins the actual Brand collection by ID |
| ProductResponse.name, description, condition | name, detail, condition; description is not mined to invent specifications/platform |
| ProductResponse.price, discount | Original price and percentage; sellingPrice computes original * (1 - percentage / 100), rounded to cents away from zero using decimal integer arithmetic; raw percentage retained; existing badge rounds to a whole percentage |
| ProductResponse.quantity | stockQuantity; stock is quantity > 0; existing guest inventory rules continue |
| ProductResponse.mainImageUrl, subImagesUrl | Resolved image and subImages, preserving backend host/path case/query; no local demo substitution |
| CategoryResponse.id, name, iconUrl | Numeric category, label and resolved uploaded icon |
| BrandResponse.id, name, logoUrl, isActive, categoryIds | Numeric brand, real name/logo/status and category IDs; product categories are not inferred from a brand's category list |
| BrandDetailsResponse.categories | Actual category ID/name links on the brand detail page |
| BannerResponse.id, imageUrl, mobileImageUrl | Numeric slide key, resolved desktop image and responsive picture source |
| BannerResponse.title, subtitle, buttonText, buttonLink | Optional overlays; missing values stay null and are omitted; existing internal Link or HTTPS CTA is used without inventing a destination |
| BannerResponse.contentPosition, displayOrder | Left/Center/Right text placement hook and ordered slides; static approved gradient presets remain presentation, not fabricated DTO data |
| TrendingOfferResponse.displayOrder, product | Ordered, deduplicated adapted products from the active endpoint; no guessed offer flag |
| BundleDetailsResponse.price, individualTotal, savings | Server bundle price, nullable separate total and nullable savings; never recomputed from the public product catalog |
| BundleDetailsResponse.items | components with numeric productId, supplied name/image, quantity and deletion flag; missing individual component stock/price is not invented |
| BundleDetailsResponse.imageUrl, subImages | Resolved main bundle image and additional image URLs; existing component composition when no main image is supplied |
| BundleDetailsResponse.availability, availabilityLabel, availableQuantity, canAddToCart | Retained authoritative availability and quantity; existing guest shared inventory can further limit quantity, never exceed the server's bundle quantity |
| BundleDetailsResponse.version, expiryDate, isActive, deactivationReason, categoryId/categoryName, displayOrder, showOnHome, timestamps | Retained in the bundle model for availability context and future synchronization |
| Optional requiresAcknowledgement, acknowledgedVersion, stockConflict, canCheckout | Preserved if supplied; not manufactured when absent from the public DTO. Public endpoints currently do not return cart acknowledgement/conflict fields |

Prices now display supplied cents (up to two decimal places) rather than silently rounding every amount to a whole shekel. Whole-number prices keep their compact display.

## Guest-state compatibility boundary

The explicitly approved scope change replaces only mock catalog lookups with loaded API models. Existing cart/wishlist actions, storage key electronicgames.store.v1, cart object, wishlist array, quantity limit, shared component-inventory calculation, live Header counts and purchase-button flow remain. Product IDs are numbers in models/wishlist; JSON cart keys are strings, so lookups account for that distinction. Bundle keys remain bundle:<numeric ID> and are distinct from product IDs.

Persisted snapshots cannot be pruned against an asynchronous empty/loading/failed catalog. They are shape-checked on initialization and retained. Saved numeric items outside the public homepage collections are resolved with existing public detail GETs. Partial lookup failures do not clear saved state. Unresolved legacy demo IDs remain stored and are not mapped by name to real records, migrated, or seeded. The panel explains unresolved saved items. Authenticated cart/wishlist APIs, merging and storage migration are deliberately untouched.

Backend bundle totals are preserved through resolveBundle/getCartLines/getWishlistItems rather than recalculated with the former demo resolver. Client quantity checks still share product/component stock. If required product stock is unavailable, guest purchasing remains conservative until that lookup is available; no stock is fabricated. Server mutation/checkout stock revalidation belongs to the authorized later shopping phase.

## Backend field gaps and limits

- Products expose no category relationship. Category navigation and filter controls remain, but category filtering explains the missing relationship instead of showing fabricated associations. Brand categories do not solve this because a brand can span categories.
- Products expose no arrival date or new-arrival flag. The New Arrivals section and its 8-card capacity remain; it currently shows an honest metadata-unavailable state. Newest sorting is unavailable. Choosing arbitrary products would violate the single-source-of-truth requirement.
- Products expose no structured specifications or platform. Empty specifications and unknown platforms are retained; search matches only supplied fields and resolved brand names.
- No featured-product flag is exposed. Featured displays the first up to 8 actual API products in backend order, without claiming a backend featured flag.
- Banners have no separate eyebrow, product-label/note, or product relationship. Those former mock-derived values are not invented. Static approved decorative words/footnote, gradient, fade, controls and image positioning remain; supplied overlays are used.
- Public bundle component DTOs expose names/images/quantities/deletion, not individual component price/stock. Bundle price, separate total, savings and availability come from the bundle DTO. Public bundle DTOs do not expose cart acknowledgement or stock-conflict outcomes; version is preserved for the later shopping phase.
- Backend ProductService emits uppercase /Images/ while deployed storage conventions use lowercase /images/. Asset resolution intentionally preserves the contract's exact case. A populated Azure asset response is needed to verify this potential Linux case-sensitivity issue; no guessed URL rewrite was added.
- Product extra-image and bundle extra-image URLs are mapped and retained. No new gallery design was introduced.
- With very few real categories/brands, Embla may not have enough content for an infinite loop. There are no fabricated records to fill the rail. Existing continuous behavior is verified with sufficient test data, and empty rails show their empty state.
- Legacy guest demo IDs remain unresolved until an explicitly authorized storage transition. They are preserved, not converted into API products or cleared.
- Authentication, cart/wishlist backend synchronization, merges, checkout, orders and administration remain later phases. Existing informational/account/newsletter placeholders remain outside this public-data integration.

## Verification

- ESLint: pass, zero errors and warnings.
- Production build: pass with Vite 8.3.7, React 19.3.1 and existing Axios 1.21.1.
- npm test: 86 tests pass, including all prior transport/unit/layout checks and 17 public-service/adapter/compatibility tests.
- Interaction suite: pass with real React components and domain services/adapters over a test-only injected Axios adapter. Covers Hero autoplay/fade/indicators, mouse dragging, touch swiping, continuous category/brand rails, pause/resume, reduced motion, guest cart/wishlist/persistence, Header navigation/counts, public section failures and scoped retries, empty envelopes, cancellation/late responses, direct numeric detail routes, real brand categories, and backend pagination.
- Existing CSS layout assertions cover 320, 390, 768, 1024 and 1440px, plus wishlist 375 and 428px. These are simulated layout/interaction checks, not visual browser or physical-device checks. No Chrome/browser automation was used.
- Read-only Azure Axios smoke check passed at 2026-11-18T22:11:24Z (2026-11-19 local time), using node --dns-result-order=ipv4first scripts/check-public-api.mjs. The earlier default-DNS Node run had mixed timeouts; independent curl GETs and the IPv4-priority Axios run confirmed the responses below. There are no application retries or transport changes to work around the verification environment.
- Development server: http://localhost:5173/ and the public-services module both return HTTP 200. This origin matches the inspected backend CORS policy.
- Reference SHA-256 remains 9D7DC712913D8D0C2C206647EF01C548FF7F80372B039E676FADC11D9715F3AF.

| Live Azure listing | Actual result |
|---|---|
| Products GetAll | HTTP 404, Products is empty; adapted to [] |
| Categories GetAll | HTTP 404, Category is empty; adapted to [] |
| Brands GetAll | HTTP 200, [] |
| Banners Active | HTTP 200, [] |
| TrendingOffers Active | HTTP 200, [] |
| Bundles Home | HTTP 200, [] |
| Bundles GetAll | HTTP 200, items [], totalCount 0, page 1, pageSize 12 |

No real IDs or uploaded image URLs are currently available. Populated Azure detail, brand-product pagination and actual uploaded-file rendering therefore remain unverified against live records; service/adapter and interaction tests cover those contracts using test-only fixtures. No records were created to fill that gap.

## Phase 2 file manifest

New:

- src/adapters/contract.js
- src/adapters/productAdapter.js
- src/adapters/categoryAdapter.js
- src/adapters/brandAdapter.js
- src/adapters/bannerAdapter.js
- src/adapters/trendingOfferAdapter.js
- src/adapters/bundleAdapter.js
- src/services/productService.js
- src/services/categoryService.js
- src/services/brandService.js
- src/services/bannerService.js
- src/services/trendingOfferService.js
- src/services/publicServices.js
- src/context/PublicCatalogContext.js
- src/context/PublicCatalogProvider.jsx
- src/hooks/useApiResource.js
- src/components/ui/ApiState.jsx
- tests/public-services.test.js
- tests/fixtures/publicApi.js
- scripts/check-public-api.mjs
- docs/phase2-public-storefront.md

Updated:

- src/services/catalogService.js - compatibility alias to the real product service
- src/services/bundleService.js - replaces the mock service with public APIs
- src/App.jsx - provider composition and independent routes
- src/context/StoreProvider.jsx - approved API lookup injection and asynchronous snapshot safety
- src/components/layout/Header.jsx - API categories and numeric brand/category navigation; branding/sticky/count behavior retained
- src/components/layout/ShoppingPanel.jsx - API model lookup, missing metadata/unresolved saved-item messaging
- src/components/carousel/HeroCarousel.jsx - supplied API slides/overlays/mobile image/position; carousel mechanics retained
- src/components/product/ProductImage.jsx - supplied resolved asset URLs and source-specific failure state
- src/components/product/ProductCard.jsx - avoid separators for absent metadata
- src/components/product/ProductDetails.jsx - supplied metadata and removal of misleading sample-stock/catalog claims
- src/components/product/BundleImage.jsx - real bundle image when supplied, existing composition otherwise
- src/components/product/BundleCard.jsx - nullable savings display and server availability label
- src/pages/HomePage.jsx - independent public sections with preserved section capacities and carousels
- src/pages/CatalogPage.jsx - real collections/filters, missing-field explanation and brand pagination
- src/pages/ProductPage.jsx - cancellable public detail request
- src/pages/BrandsPage.jsx - real brand detail/category links
- src/pages/BundlesPage.jsx - real bundle detail/listing and pagination
- src/utils/bundles.js - numeric JSON-key lookup compatibility; retain adapted server bundle models/totals
- src/utils/catalog.js - nullable/numeric filter support, safe missing-date sorting, supplied percentage and cent display
- src/styles/storefront.css - picture sources inherit approved Hero image rules; supplied content-position hooks
- tests/ui-check.mjs - test-only API transport, numeric IDs, all prior interactions and new reliability/route/pagination checks
- README.md - current public integration status and verification links
- docs/api-integration.md - link from the approved Phase 1 foundation to this Phase 2 report

No changes were made to Footer, backend, reference HTML, Axios foundation, environment configuration, package manifests or branding assets during Phase 2. Other pre-existing uncommitted changes shown by git are earlier work, not this phase's edits. Archived src/mocks files remain for existing test fixtures and future approved cleanup, with no runtime imports from active frontend modules. Test fixtures never become application fallback data.

## Follow-up source review and formatting boundary

All 60 currently modified/untracked files were inventoried and reviewed against the actual Git diff and source. Earlier Phase 1, Cancellation Policy and bundle-wishlist changes were distinguished from Phase 2 work and retained. No duplicated imports, unused variables or broken imports remain in the reviewed source; ESLint is clean. CatalogPage's overwritten products/loading props were removed so its selected API resource is the sole source for those values.

This follow-up changed only the following existing files; it added no files:

- src/adapters/trendingOfferAdapter.js: validates the actual nested ProductResponse and supplied positive DisplayOrder, including the backend's maximum of 1,000,000; delegates product adaptation without defaults or input mutation.
- src/components/ui/ApiState.jsx: makes state branches reviewable and uses nullish selection for supplied loading content. Non-product resources retain their generic loading state; product callers supply the existing skeleton component.
- src/pages/HomePage.jsx: explicitly requests 8 Featured and 8 New Arrivals skeletons; Trending Offers retains its 6 skeletons and offers-product-grid class.
- src/pages/CatalogPage.jsx: explicitly requests 8 catalog skeletons and derives products/loading locally from the selected API resource rather than overwriting incoming props.
- tests/fixtures/publicApi.js: test-only offer positions now follow the real backend's consecutive 1-based ordering.
- tests/public-services.test.js: adds direct adapter delegation, input immutability, missing/invalid DTO rejection, empty/error responses, range boundaries and ordered distinct numeric-product checks. Existing assertions were retained.
- tests/ui-check.mjs: adds loading checks for all three homepage sections, ARIA busy state, preserved grid classes, unaffected Hero/categories, catalog and offers-catalog loading, and cancellation of those pending test requests. Existing interaction assertions were retained.
- docs/phase2-public-storefront.md: records this review, file list, verification and formatting blocker.

The rest of the Phase 2 file manifest above remains valid. Hash comparison confirms the approved Phase 1 files (src/api/ApiError.js, src/api/apiClient.js, src/config/api.js, src/utils/assets.js, .env.example, package.json, package-lock.json and all three foundation test files) are byte-for-byte unchanged by this follow-up. Footer, the reference HTML, backend, Azure and database records were not edited. No dependencies were installed.

Source edits were performed as separate, individually reviewable file patches. After source review and preliminary tests, the exact requested offline Prettier command was attempted as a standalone command, with an explicit list of reviewed Phase 2 files and no edit script attached. It failed with ENOTCACHED under the sandbox. The subsequent request for access to the existing user cache was declined before execution. Prettier therefore did not run; formatting is still pending and is not claimed as completed. There was no network fallback, project install, alternate-cache workaround or second combined edit/format command.

Final code checks: ESLint passed with zero warnings/errors; the production build passed; all 86 unit/layout/transport tests passed; the separately invoked public API suite passed all 17 tests. The interaction suite passed, including the new 8/8/6 skeleton assertions, empty/error isolation, cancellations and existing cart/wishlist/carousel behavior. git diff --check passed. No live Azure requests were repeated in this follow-up: the dated empty-Azure observations above are prior verification, not a claim about newly queried database contents.

### Hero Banner integration status

The active-banner service, adapter, optional title/subtitle/CTA fields, ordered numeric slide keys, desktop/mobile asset URLs and ContentPosition hooks are already integrated. Existing autoplay, fade, dragging, swiping, indicators, pause/resume and reduced-motion logic remain. This follow-up made no Hero source/style changes.

Remaining Hero work is live populated-data and visual confirmation: actual uploaded desktop/mobile images, missing optional overlays, HTTPS/internal CTA destinations, and Left/Center/Right placement. Center currently centers text within the existing approved copy column; it does not introduce a new full-width centered overlay layout. Full-banner centering would need a separate visual decision. The public DTO still has no eyebrow, product label/note or product relationship, so none is fabricated. Asset path-case verification also awaits a populated response. Existing simulated interaction tests do not replace that visual verification.

The unresolved product category/arrival/specification/platform gaps and bundle component-stock/acknowledgement limits are unchanged; see Backend field gaps and limits above. Formatting cache access is the remaining local execution blocker. No authentication, cart synchronization, checkout or Phase 3 work was started.

## Next approval boundary

The public Phase 2 implementation is complete within the exposed contracts; the requested formatting pass remains pending because cached-formatter access was declined. Before Phase 3, complete that formatting step and review the field gaps and legacy guest demo IDs. No Phase 3 work or authenticated shopping operations have been started.
