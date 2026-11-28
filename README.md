# ElectronicGames Frontend

A functional React + JavaScript storefront built on the approved `reference-homepage.html` design. The reference is unchanged.

## Run locally

```powershell
npm.cmd install
npm.cmd run dev
```

Open the Local URL printed by Vite. On Windows, `npm.cmd` avoids PowerShell execution-policy restrictions on `npm.ps1`.

## Implementation Reports

Public storefront data now comes from the deployed backend through the centralized Axios client. Configure VITE_API_BASE_URL using .env.example (this workspace has .env.local). See [Phase 1 infrastructure](docs/api-integration.md) and the [Phase 2 integration report](docs/phase2-public-storefront.md) for endpoints, DTO mappings, changed files, test results and remaining backend field gaps. There are no runtime mock catalog imports or mock API fallbacks. Authentication and shopping synchronization remain later phases.

The first two reports are linked above. This chronological index adds the remaining eight links without duplicating those references. Reports describe their respective phases and may contain historical limitations or verification results.

| Report | Description |
| --- | --- |
| API Integration | API configuration, centralized Axios transport, error handling, and cancellation. |
| Phase 2: Public Storefront | API-backed products, categories, brands, banners, Trending Offers, and bundles. |
| [Phase 3: Products Management](docs/phase3-products-management.md) | Product contracts, DTO mapping, image uploads, mutation handling, and verification. |
| [Phase 4: Categories Management](docs/phase4-categories-management.md) | Category updates, icon validation/rendering/cleanup, and deletion restrictions. |
| [Phase 5: Brands Management](docs/phase5-brands-management.md) | Category associations, logos, activation/public visibility, and product relationship safeguards. |
| [Phase 6: Orders Management](docs/phase6-orders-management.md) | Order filtering, pagination, saved details, statistics, and status-transition actions. |
| [Phase 7: Customers Management](docs/phase7-customers-management.md) | Role-restricted customer views, account status management, and order history. |
| [Phase 8: Bundles Management](docs/phase8-bundles-management.md) | Bundle contracts, components, galleries, availability, and version/conflict handling. |
| [Phase 9: Hero Banners Management](docs/phase9-hero-banners-management.md) | Desktop/mobile images, overlays, CTA validation, activation, and ordering. |
| [Phase 10: Trending Offers Management](docs/phase10-trending-offers-management.md) | Role-protected offer management, product selection, ordering, and verification. |


The historical UI/demo implementation notes below are retained for context; the Phase 2 report describes current data behavior, including empty Azure records and unavailable arrival/category metadata.

```powershell
npm.cmd run lint
npm.cmd test
npm.cmd run test:ui
npm.cmd run build
npm.cmd run preview
```

## Implemented

- Original logo extracted without alteration; navy `#101F49` and coral `#EE4C67`; fixed light appearance.
- Sticky responsive header with a scroll shadow and measured anchor offsets, search, desktop category dropdown, and accessible mobile navigation drawer.
- API-driven hero: smooth timed autoplay, mouse dragging, touch swiping, clickable indicators, keyboard navigation, pause/play.
- Categories and Brands: one row, continuous seamless scrolling, manual mouse/touch movement, no navigation arrows.
- Automatic movement pauses while hovered, focused, dragged, offscreen, or in a hidden tab. Explicit pause and reduced-motion preferences take precedence. Motion restarts safely after carousel resize/reinitialization.
- Reusable product cards with images, savings, wishlist toggles, add-to-cart, and accessible Quick View.
- Homepage capacity: 8 Featured, 6 Trending Offers and 8 New Arrivals; real records and supported metadata determine actual counts. Benefits, Brands, newsletter and Footer remain.
- All eleven circular category icons use exact two-tone strokes: #102653 and #EE4C67.
- Three bundle sets with component image compositions, quantities, separate pricing, savings, derived availability, dedicated detail pages, and stock-aware cart actions.
- Search and catalog pages with URL-based category, brand, budget, offer, and sorting filters.
- Brand pages with subcategory links and product detail pages.
- Cart quantities, removal, subtotal, wishlist, empty states, local persistence, and toast feedback. Regular items and overlapping bundles consume the same component inventory.
- Each bundle is one cart/order-summary line, preserving per-set component quantities and multiplied order quantities.
- Independent public domain services with skeleton, empty, error, scoped retry and cancellation behavior.
- Informational footer dialogs and honest newsletter/account placeholders.

## Architecture

- `src/components/`: carousel, product, layout, and accessible UI primitives.
- `src/pages/`: Home, Catalog, Brand, Product, and Bundle views.
- `src/context/`: persistent shopping state and notifications.
- `src/hooks/`: shared motion preferences and carousel lifecycle.
- `src/mocks/`: organized sample catalog and local imagery map.
- `src/services/catalogService.js`: mock data boundary; replace only after inspecting the actual ASP.NET Core API contract.
- `src/utils/`: pure pricing, filtering, stock allocation, bundle resolution, internal order summaries, and shopping-state logic.
- `src/services/bundleService.js`: promise-based mock bundle adapter; it contains no speculative endpoints.
- `src/styles/storefront.css`: responsive brand styling; Tailwind 4 is configured through `@tailwindcss/vite`.

No backend files or API endpoints were created or modified. No server requests, authentication, payments, orders, or real subscriptions are implemented.

## Compatibility

Installed and verified with Node 22.12.0, React/React DOM 19.3.1, and Vite 8.3.7.

- Embla React, Autoplay, and Auto Scroll are aligned at 8.6.0.
- Lucide and Radix Dialog declare React 19 compatibility.
- Tailwind's Vite plugin declares Vite 8 compatibility.
- Radix Dialog provides focus trapping, Escape dismissal, background scroll locking, and dialog semantics.
- ESLint 10 in the original starter requires Node 22.13+. ESLint 9.39.5 is used to run checks on this machine's Node 22.12. It is marked out of support by npm; after updating the local Node runtime, restore ESLint 10 and its matching `@eslint/js`.
- jsdom is a development-only dependency for DOM integration checks.

## Verification

`npm test` covers pricing, brand/category/search/budget filters, immutable sorting, quantity bounds, wishlist toggling, serialization, and invalid persisted data.

`npm run test:ui` mounts the actual React app using Vite and jsdom. It checks homepage sections, autoplay and indicators, mouse dragging, touch swiping, both continuous rails, pause behavior, reduced motion, cart subtotal/quantities, wishlist persistence, Quick View, brand navigation, and newsletter feedback. Layout measurements are simulated; these checks are not visual browser tests.

Build and lint pass. The npm registry audit reported zero vulnerabilities during implementation. Development HTTP checks returned 200.

Browser access was denied during this session. Desktop/mobile visual rendering, real-device gestures, image availability in the user's browser, zoom, and screen-reader checks remain to be checked. Responsive rules cover desktop, tablet, 700px mobile, and narrow 320px layouts.

Reference SHA-256: `9D7DC712913D8D0C2C206647EF01C548FF7F80372B039E676FADC11D9715F3AF`.

## Images and demo content

The original logo is preserved at `public/images/logo.png`. All eight product images have been downloaded to `public/images`, decoded and validated as PNG/JPEG images. `src/mocks/images.js` maps to local files, including the actual `switch.jpg` and `xbox.jpg` filenames. Download sources, dimensions, sizes, and results are recorded in `scripts/image-download-report-20261110-232129-1c306e89.json`. The reusable `scripts/download-demo-images.ps1` preserves existing files and rejects invalid image content. These are development/demo assets only; verify usage permissions before production deployment. Labeled runtime fallbacks remain available if a local image fails to load.

Product image sources:

- [Sony PS5](https://store.sony.co.nz/archived-playstation-console/PLAYSTATION5W.html)
- [PlayStation DualSense](https://www.playstation.com/en-us/accessories/dualsense-wireless-controller/)
- [Logitech PRO X](https://www.logitechg.com/en-us/shop/p/pro-x-gaming-headset-blue-voice-mic-tech)
- [Logitech PRO keyboard](https://www.logitechg.com/en-us/shop/p/pro-mechanical-gaming-keyboard)
- [Logitech G502](https://www.logitechg.com/en-us/shop/p/g502-hero-gaming-mouse)
- [Nintendo Switch OLED listing](https://www.bestbuy.com/product/nintendo-switch-oled-model-w-joy-con-white/6470923)
- [Xbox controller](https://www.xbox.com/en-US/accessories/controllers/xbox-wireless-controller)
- [ASUS TUF monitor](https://www.asus.com/displays-desktops/monitors/tuf-gaming/tuf-gaming-vg27aq/)
- Brand marks: Simple Icons CDN, with visible text wordmarks if an icon is unavailable.

Product prices, discounts, dates, and availability are sample data. Empty categories and brands display a useful empty state. Policy and contact content await confirmed store information. Account/checkout and newsletter integrations remain intentionally disabled until their real services are specified.

## Bundle inventory rules

Bundle definitions store only component product IDs, quantities, descriptive text, and the special price. They have no independent inventory. Available sets equal the minimum floor of each component stock divided by its required quantity. Pricing bought separately uses component current prices, avoiding inflated savings.

The cart checks individual products and every bundle against the same stock. Quantity changes and persisted-cart restoration enforce those limits. The internal `createOrderItems` model preserves one line per bundle, its special unit price, and each component's per-set and total quantities. This is an internal model, not an assumed ASP.NET request contract. Future API integration must map the confirmed backend schema and revalidate inventory/prices server-side.

The Duo Station Set requires two monitors while the mock inventory contains one; its unavailable state is intentional. Product sections repeat products across merchandising sections but contain eight unique IDs in Featured Products and New Arrivals, and six unique IDs in Trending Offers.

The test suite includes 20 unit/rule checks and the React integration script. Responsive-rule assertions cover 320, 390, 768, 1024, and 1440px; they are not a substitute for visual device testing. No project dependencies were added for these improvements.
