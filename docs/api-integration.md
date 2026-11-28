# API integration — Phase 1

For completed public storefront integration, see [Phase 2](phase2-public-storefront.md).

This document describes Phase 1, which adds the transport and configuration foundation only. It does not connect
the storefront services, change shopping state, perform login, or execute merges.
Public adapters and replacement of mock catalog imports belong to Phases 2–3.
There is no mock fallback in the API client.

## Environment

`.env.example` contains the approved Azure origin. A git-ignored `.env.local`
configures this workspace. Copy the example when configuring another checkout:

```powershell
Copy-Item .env.example .env.local
npm.cmd run dev
```

Set `VITE_API_BASE_URL` in the frontend build environment for production. Vite
embeds this public value at build time: restart development or rebuild after a
change. Local ASP.NET origins such as `http://localhost:5000` are also supported.
No secret or JWT belongs in a `VITE_` environment variable. No deployed origin
is hardcoded into application JavaScript. The configured origin does not need
an `/api` suffix; service endpoint paths already include `api/`.

The backend's inspected CORS policy allows `http://localhost:5173`. Additional
frontend deployment origins require separately approved backend configuration.
Frontend and backend remain separate projects.

## Client contract

`src/api/apiClient.js` exports `apiClient` and the testable `createApiClient()`.
The client uses one Axios instance per factory, with centralized request and
response interceptors. Axios is a runtime dependency (verified with 1.21.1,
Node 22.12.0, React 19.3.1 and Vite 8.3.7). Supported methods remain `request`,
`get`, `post`, `put`, `patch`, and `delete`. The exported singleton remains
`apiClient`; `setAccessTokenProvider()` retains its existing interface.

The native Fetch implementation has been removed. The Axios transport explicitly
selects XHR in browsers and HTTP in Node, with no Fetch adapter fallback.
`createApiClient({ adapter })` supports Axios adapter injection for tests;
the former test-only `fetchImpl` option is no longer supported.

```js
import { apiClient } from "../api/apiClient.js";

const { data, status, message } = await apiClient.get(
  "api/customer/Products/GetAll",
  { signal },
);
```

Successful `ServiceResult<T>` envelopes are unwrapped into
`{ data, status, message }`. Pagination remains inside `data`; the client does
not invent record models. HTTP status is preserved, including `202 Accepted`.
JSON strings, successful `text/plain` identity responses and empty/204 responses
are supported. HTTP failures, `success: false`, validation ProblemDetails,
malformed JSON and HTML error pages are not converted into catalog data.

Object bodies use JSON. `FormData` bodies retain transport-generated multipart
boundaries in both XHR and HTTP adapters. Query parameters are encoded centrally; null/undefined values are
omitted. Requests must use API-relative paths; foreign-origin paths and escapes
outside the API prefix are rejected. Node HTTP redirects are disabled with
`maxRedirects: 0`. Browser XHR redirects follow browser/CORS behavior; Axios
cannot disable those using the Node-only redirect setting.

## Authentication hook

Authentication is opt-in per request with `{ auth: true }`. Missing tokens fail
before the network request. Public requests omit Authorization, including any
stale header supplied by a caller. Protected requests read the token getter for
every request, so login/logout changes do not leave a cached header behind.

```js
// Connect this to the actual auth/session provider in Phase 4.
apiClient.setAccessTokenProvider(() => authSession.accessToken);
const result = await apiClient.get("api/customer/Cart/Get", { auth: true });
```

This foundation does not store JWTs, decode roles, add authentication UI, redirect
on 401/403, refresh tokens, or modify guest localStorage. Those are later phases.
Cross-origin cookies and automatic XSRF headers are disabled; the inspected
backend uses Bearer authentication. Browser-managed same-origin cookie behavior
is governed by XHR.

## Errors, cancellation and merge safety

`ApiError` exposes `kind`, HTTP `status`, backend `code`, validation `details`,
failure `data`, and `outcomeUnknown`. Kinds include `configuration`, `auth`,
`http`, `api`, `protocol`, `network`, `timeout`, and `aborted`.
`isAbortError(error)` recognizes cancellation through its `AbortError` name.

Requests accept AbortSignal and default to a 20-second deadline covering both
the request and response body. The deadline uses AbortController alongside the
Axios timeout, so adapter cancellation and connection/response timeouts normalize
consistently. Axios `ERR_CANCELED` becomes `AbortError`; `ETIMEDOUT` and
`ECONNABORTED` become timeout ApiErrors. Override with `timeoutMs`; zero disables
the deadline. Timers and caller listeners are removed after completion.

JWT headers are set by the request interceptor. A response interceptor handles
envelope normalization, followed by an error interceptor for backend errors and
Axios transport failures. Instances do not modify global Axios defaults.

There are **no automatic retries**, including after 401, 409, network failure,
timeout, cancellation, or malformed response. Mutations whose response is lost,
unreadable, or reports a server failure can have `outcomeUnknown: true`.
The backend's `CART_MERGE_CONFLICT` and `CART_MERGE_UNAVAILABLE` responses are also
marked uncertain. Callers must preserve the guest snapshot and reconcile the
outcome; the client cannot prove that a mutation was rolled back.

`outcomeUnknown: false` is not permission to automatically retry a mutation.
In particular, cart merge `requestId` provides correlation, not deduplication.
Merge orchestration and partial-result cleanup are deferred to Phase 5.

## Assets

`src/utils/assets.js` exports `resolveAssetUrl(value, { baseUrl }?)` for
backend-provided files. Absolute HTTP(S) URLs are retained. Relative paths resolve
against the configured API origin/base. Empty, malformed, credential-bearing,
protocol-relative and unsafe-scheme inputs return null. Path casing and query
strings are preserved; the helper does not guess an `/images/` directory,
rewrite HTTP to HTTPS, inject placeholders, fetch images or attach JWTs.
Frontend-owned logo assets remain separate.

Uploaded asset availability cannot be confirmed from the previously empty live
catalog. Verify actual URLs when real records are exposed. The inspected backend
uses both `/Images/` and `/images/`; Linux path casing and forwarded HTTPS scheme
handling remain backend deployment checks, not frontend URL rewrites.

## Confirmed contracts and pending field gaps

Inspected source (read-only), relative to the adjacent backend project:

- `ElectronicGames.BLL/Services/Common/ServiceResult.cs`
- `ElectronicGames.PL/Areas/Identity/Controllers/AccountController.cs`
- `ElectronicGames.DAL/Dto/Responses/UserResponse.cs`
- `ElectronicGames.DAL/Dto/Requests/MergeCartRequest.cs`
- `ElectronicGames.BLL/Services/Classes/CartService.cs`
- `ElectronicGames.BLL/Services/Classes/BannerService.cs`

Phase 2 adapters must explicitly address the audit's existing gaps:

- Product responses do not expose category ID/name, `arrivedAt`, `platform` or
  `specs`; `description` maps to the existing descriptive copy field. Category
  relationships and newest-arrival ordering must not be fabricated.
- Product `price` is original price and `discount` is a percentage, while cart
  and wishlist responses expose different selling-price fields.
- Numeric IDs must be normalized consistently across routes and shopping state.
- Banners supply scalar overlay fields and `contentPosition`, not the mock
  promotion's title arrays/product associations.
- Bundles supply item DTOs, server availability/prices, version and
  acknowledgement requirements; current guest state lacks versions.
- Registration returns a success message, not a JWT. Login is required before
  authenticated merges. No refresh-token endpoint was found in the audit.

No missing contract field has been filled with invented data in Phase 1.

## Verification

`tests/api-client.test.js` exercises injected Axios adapter responses: no login,
registration, merge, upload or other mutation is sent to Azure. Tests cover
envelopes, validation, auth headers, cancellation, deadlines, uploads, path
isolation and non-retry behavior. `tests/api-config.test.js` covers URL validation
and backend asset resolution. `tests/api-axios-transport.test.js` uses an isolated
local HTTP fixture server for real Axios JSON/multipart requests, response-body
deadlines and redirect non-replay. A separate jsdom process verifies the XHR
adapter's Authorization headers, multipart boundary and timeout handling; it is
not a visual browser test. Existing unit/layout and interaction suites remain
the regression checks. Run:

```powershell
npm.cmd run lint
npm.cmd run build
npm.cmd test
npm.cmd run test:ui
```

The original Phase 1 verification passed ESLint, the production build, 60
unit/layout tests and the interaction suite. A read-only Azure brands GET using
curl returned HTTP 200 with an empty array. Browser-to-Azure verification remains
for Phase 2. The Axios migration adds transport-specific tests and reruns the
full regression suite. No Azure mutations are performed by these tests.

Axios migration verification passed: ESLint, production build, all 69
unit/layout/transport tests (30 foundation checks), and the interaction suite.
An in-memory browser production bundle and Vite module/environment check also
passed. Application UI components, API environment values and the asset resolver
were unchanged. Phase 2 has not started.

Implementation references: [Axios interceptors](https://axios-http.com/docs/interceptors),
[AbortController cancellation](https://axios-http.com/docs/cancellation), and
[request configuration](https://axios-http.com/docs/req_config).
