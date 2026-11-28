# Phase 9 — Hero Banners Management

Dashboard routes: `/admin/banners`, `/superadmin/banners`. Both use the existing role guards, AuthProvider, DashboardLayout and centralized Axios client. The sidebar label remains Hero Banners; its former placeholder path `hero-banners` is replaced with the approved `banners` path.

## Source audit and API availability

Verified against sibling backend source, read-only: `ElectronicGames.PL/Areas/Admin/Controllers/BannersController.cs`, Customer `BannersController.cs`, DAL `Models/Banner.cs`, `Dto/Requests/BannerRequest.cs`, `Dto/Responses/BannerResponse.cs`, `Repository/Classes/BannerRepository.cs`, BLL `Services/Classes/BannerService.cs`, `BlobFileServices.cs`, `Services/Common/BannerOptions.cs`, and PL `Extensions/ServiceExtensions.cs`. Older backend documentation describes filesystem images; current DI registers BlobFileServices, so the implementation follows current source.

| Method and exact path | Request | Envelope data | Roles | Actual behavior / availability |
|---|---|---|---|---|
| GET `/api/Admin/Banners` | None | `List<BannerResponse>` | Admin, SuperAdmin | Available; complete collection, including inactive; no pagination or server search |
| GET `/api/Admin/Banners/{id:int}` | Numeric ID | `BannerResponse` | Admin, SuperAdmin | Available; 404 `BANNER_NOT_FOUND` if absent |
| POST `/api/Admin/Banners` | Multipart `BannerRequest` | `BannerResponse` | Admin, SuperAdmin | Available; requires desktop Image and DisplayOrder |
| PATCH `/api/Admin/Banners/{id:int}` | Multipart `BannerUpdateRequest` | `BannerResponse` | Admin, SuperAdmin | Available; partial update, omitted values preserved |
| PATCH `/api/Admin/Banners/{id:int}/Enable` | No body | `BannerResponse` | Admin, SuperAdmin | Available; active feed includes this banner; other banners unaffected |
| PATCH `/api/Admin/Banners/{id:int}/Disable` | No body | `BannerResponse` | Admin, SuperAdmin | Available; active feed excludes this banner; frontend requires confirmation |
| DELETE `/api/Admin/Banners/{id:int}` | No body | Success string | Admin, SuperAdmin | Available; confirmed hard deletion; no product/order relationships |
| GET `/api/Customer/Banners/Active` | None | `List<BannerResponse>` | Anonymous | Existing storefront endpoint, unchanged; active records only, 200 `[]` when empty |

All responses use the existing ServiceResult normalization. No new Axios instance, API endpoint, database operation, runtime fixture, or automatic retry is introduced.

## Exact DTOs and validation

`BannerRequest`: required `Image`, optional `MobileImage`, nullable `Title` (150 characters), `Subtitle` (500), `ButtonText` (80), `ButtonLink` (2048), `ContentPosition` (Left=1, Center=2, Right=3; default Left), required `DisplayOrder` (0–1,000,000), `IsActive` (default true). Text overlays are optional; a title is not falsely required.

`BannerUpdateRequest`: optional Image/MobileImage; `RemoveMobileImage`; optional text properties; `ClearTitle`, `ClearSubtitle`, `ClearButtonText`, `ClearButtonLink`; nullable ContentPosition/DisplayOrder/IsActive. Null/omitted properties preserve saved values. Supplied empty text clears a value, and dedicated clear flags also clear it. Sending a clear flag with its text property, or MobileImage with RemoveMobileImage, is rejected as `CONTRADICTORY_BANNER_UPDATE`. The frontend sends only changed values and uses clear flags without conflicting values. Unchanged images and ordering are omitted. No-op frontend saves are rejected locally. Editing status uses the separate confirmed action to prevent bypassing Disable confirmation.

`BannerResponse`: numeric `id`, nullable `imageUrl`, `mobileImageUrl`, `title`, `subtitle`, `buttonText`, `buttonLink`; string `contentPosition`; numeric `displayOrder`; boolean `isActive`; server `createdAt`, nullable `updatedAt` (UTC). The existing `adaptBanner` maps asset URLs centrally to `image`/`mobileImage`. Admin service additionally rejects duplicate IDs, impossible order values and detail/mutation ID mismatches. Successful mutations with unreadable DTOs are treated as uncertain outcomes.

## Images and cleanup

PNG/JPG/JPEG/WebP only, matching extension/MIME/signature, nonempty, default maximum 5 MiB per image. PNG requires at least 8 signature bytes, JPEG 3, WebP 12; GIF/SVG are rejected. Validation is signature-based, not complete raster decoding. BannerOptions can configure a different limit (1 byte–20 MiB); no public configuration endpoint exposes the deployed value. The frontend uses the verified 5 MiB default and displays actual server validation errors. Backend remains authoritative.

Current upload keys are generated under `banners/` in Blob storage. Saved images use the centralized asset resolver. Selected valid files use revocable local object URLs; rejected files are not previewed. Desktop and mobile loading/error states are independent. Mobile falls back to desktop if not configured or explicitly removed. The desktop image cannot be removed, only replaced. The frontend never deletes blobs itself.

Backend uploads new images, saves metadata, then attempts cleanup of replaced/removed old images if no other record references them. Failed uploads/saves attempt cleanup of newly uploaded files. Deletion commits metadata removal before cleaning up unreferenced desktop/mobile blobs. Cleanup failures are logged; they do not roll back committed metadata. Cross-storage transactions and orphan reconciliation are not exposed. No cleanup guarantee is fabricated.

## CTA, preview, positioning and ordering

Backend accepts a local single-slash path, or default-port HTTPS to an exact configured AllowedHttpsHosts hostname; credentials, backslashes, decoded controls and protocol-relative links are rejected. External hosts default to none. The frontend checks URL safety but cannot know the deployed allowlist; server rejections remain visible and preserve the draft. Unchanged stored links are omitted on edit.

Saved and unsaved previews are clearly labelled and show separate desktop/mobile layouts, literal editable text, content position and CTA. CTA preview is deliberately non-navigating so it cannot discard a draft or execute a destination. Both CTA fields are needed to render it. No text is baked into artwork. Previews are a dashboard layout aid; they do not claim to be pixel-identical to the animated storefront.

Lists sort DisplayOrder ascending, then ID ascending. Duplicate order values are permitted. PATCH changes the selected banner's order only; no dedicated reorder endpoint exists. There is no invented bulk reorder, pagination, scheduling, desktop removal or configuration-fetch operation.

## Reliability and scope

AbortController cancels abandoned reads and component work. All mutations use synchronous ref locks, prevent dialog dismissal while pending, preserve drafts on errors, and reload real list data after success. An uncertain outcome or backend save/delete conflict blocks subsequent writes until a successful fresh collection read; no automatic mutation retry occurs. No optimistic public visibility changes are made. The backend has no concurrency token, so updates across multiple administrator tabs remain last-write-wins.

Only banner-related source and dashboard wiring/navigation tests change. Storefront Hero, motion hook, carousel styles, public banner service, existing adapter, shopping providers, Header/Footer and reference homepage remain unchanged from the Phase 9 baseline. No backend, migration, database or Azure mutation is performed. Test mutations use local isolated Axios fixtures only.

## Verification scope

Banner tests cover DTOs, exact authenticated methods/paths, empty/error responses, cancellation, multipart fields, text clearing, image signatures, file limits, CTA safety, ordering, activation, deletion, independent image failures, draft preservation, local preview cleanup, duplicate submission, conflict recovery and role access. CSS constraint tests cover 320/375/390/428/768/1024/1440px and reduced motion. These are automated JSDOM/CSS checks, not browser screenshot or physical-device verification.

Actual final outcomes:

- Focused banner + Dashboard UI run: 59 passed (51 banner tests/subtests and 8 Dashboard tests/subtests), 0 failed.
- Complete serial `node --test --test-concurrency=1 tests/*.test.js`: 410 passed, 0 failed, 0 skipped.
- `npm.cmd run test:auth:ui`: 31 PASS groups, exit 0 (including StrictMode, Web Locks and guest/account regressions).
- `npm.cmd run test:ui`: 33 PASS groups, exit 0 (including Hero autoplay, fade, drag/swipe, indicators, keyboard looping and reduced motion).
- `npm.cmd run lint`: exit 0.
- `npm.cmd run build`: exit 0. Existing nonblocking >500 kB chunk warning remains; main JS 682.91 kB (205.36 kB gzip).
- `git diff --check`: exit 0. Baseline hash review separates Phase 9 from pre-existing dirty/untracked work.
- Reference HTML SHA-256 remains `9D7DC712913D8D0C2C206647EF01C548FF7F80372B039E676FADC11D9715F3AF`.

Live authenticated mutations are intentionally not executed against Azure or any database. No browser screenshot or physical-device QA is claimed.

## Phase 9 file inventory

Created:

- `src/services/adminBannerService.js`
- `src/utils/bannerManagement.js`
- `src/pages/dashboard/BannersManagementPage.jsx`
- `src/components/dashboard/BannerManagementForm.jsx`
- `src/components/dashboard/BannerPreview.jsx` (includes reusable BannerImage)
- `src/styles/dashboard/banner-management.css`
- `tests/fixtures/adminBanners.js`
- `tests/banner-management.test.js`
- `tests/banner-management-ui.test.js`
- `tests/banner-management-layout.test.js`
- `docs/phase9-hero-banners-management.md`

Modified:

- `src/App.jsx` — instantiate/inject the existing-client banner service for both protected roots.
- `src/components/dashboard/DashboardLayout.jsx` — register the shared banners page and remove its placeholder.
- `src/config/dashboardNavigation.js` — route the existing Hero Banners label to the approved `/banners` child path.
- `tests/dashboard-ui.test.js` — explicitly allow the verified banner collection GET, assert the implemented page/route, and extend anonymous/role-denial checks to banner routes. Existing authorization, Bundles, logout, mobile gestures and shopping-isolation assertions remain.
- `tests/dashboard-layout.test.js` — update the expected Hero Banners child path; preserve role/menu assertions.
