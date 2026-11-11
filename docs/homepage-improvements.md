# Homepage improvement delivery

The existing React storefront was extended without replacing its approved design. No project dependencies were added. No backend files or endpoints were created or modified.

## Implemented behavior

- The existing main header/navigation sticks at the top in document flow. Scrolling adds a restrained shadow. A ResizeObserver measures its actual height for anchor offsets on desktop and mobile.
- All eleven circular category icons now use custom, consistent vector paths with #102653 navy and #EE4C67 coral. The main website navy remains #101F49.
- Featured products, Trending Offers, and New Arrivals each display eight distinct product IDs. Desktop grids retain four columns, with two on tablet/mobile.
- Three new bundle sets include component image compositions, descriptions, product quantities, price bought separately, special price, savings, availability, detail navigation, and Add to Cart.
- Bundle availability is derived from component inventory, with repeated references aggregated and quantities floored. Individual items and overlapping bundles share the same cart allocation.
- A bundle remains one cart line at its special price. Its component details appear in the cart and are preserved in the internal order-summary model with per-set and total quantities. There is no independent bundle stock.
- The existing local cart/wishlist persists. Restoration validates IDs and clamps component reservations against current mock inventory.
- All product scoring displays, data fields, icons, labels, and related styles were removed.
- Hero autoplay, mouse/touch gestures, smooth transitions, indicators, pause/play, and reduced-motion behavior remain intact. Category and brand rails retain continuous motion and manual gestures without arrows.

## Mock bundle examples

| Set | Bought separately | Bundle price | Savings | Initial component-derived stock |
| --- | ---: | ---: | ---: | ---: |
| PlayStation Starter | ₪2,768 | ₪2,499 | ₪269 | 10 |
| Competitive Desk | ₪947 | ₪799 | ₪148 | 10 |
| Duo Station | ₪2,758 | ₪2,399 | ₪359 | 0 |

The Duo Station requires two monitors and two headsets, while the mock catalog has one monitor. Its disabled Add to Cart state is intentional.

## Files changed

### Existing source

- `src/App.jsx`: parallel mock catalog/bundle loading, bundle routes, and updated informational copy.
- `src/pages/HomePage.jsx`: eight-product sections, two-tone category artwork, and the dedicated Bundles section.
- `src/components/layout/Header.jsx`: sticky scroll state, measured offsets, and bundle navigation links.
- `src/components/layout/Footer.jsx`: bundle navigation and cleaned-up sample-data copy.
- `src/components/layout/ShoppingPanel.jsx`: unified product/bundle cart lines, component details, stock-aware quantities, and special-price subtotals.
- `src/components/product/ProductCard.jsx`: availability-only metadata, stock-aware actions, and stable product identifiers.
- `src/components/product/ProductDetails.jsx`: product-information cleanup and stock-aware Add to Cart.
- `src/components/product/ProductGrid.jsx`: eight-item loading skeleton.
- `src/context/StoreProvider.jsx`: shared inventory allocation, bundle-aware cart actions, and internal order summaries.
- `src/utils/store.js`: inventory-aware reducer and persisted-cart validation.
- `src/mocks/catalog.js`: numeric product inventory, offer eligibility, and cleaned-up mock data.
- `src/mocks/images.js`: formatting only; all local image mappings are preserved.
- `src/styles/storefront.css`: sticky header, bundle layouts, responsive rules, and removal of unused scoring styles.

### New source

- `src/components/product/CategoryIcon.jsx`
- `src/components/product/BundleImage.jsx`
- `src/components/product/BundleCard.jsx`
- `src/pages/BundlesPage.jsx`
- `src/mocks/bundles.js`
- `src/services/bundleService.js`
- `src/utils/bundles.js`

### Tests and documentation

- `tests/catalog.test.js`: existing tests adapted to the inventory-aware reducer.
- `tests/ui-check.mjs`: existing interaction coverage retained; checks added for sticky scroll treatment, every icon, section uniqueness, bundle details, unavailable sets, quantities, persistence, and subtotal.
- `tests/bundles.test.js`: seven bundle pricing/inventory/order-model tests.
- `tests/layout.test.js`: five viewport rule checks and a source cleanup check.
- `package.json`: test script now discovers every `*.test.js` file.
- `README.md`: implemented features, stock rules, service boundaries, and QA notes.
- `docs/homepage-improvements.md`: this delivery log.

## Verification results

- `npm.cmd run build`: passed.
- `npm.cmd run lint`: passed without warnings or errors.
- `npm.cmd test`: 18 passed, 0 failed.
- `npm.cmd run test:ui`: passed, including all existing carousel/shopping checks and new bundle interactions.
- Responsive rule checks: 320, 390, 768, 1024, and 1440px.
- Development HTTP checks: 200 for the homepage, bundle directory, bundle details, React source modules, and original logo.
- Source scan: no product scoring UI/data/imports/labels/styles remain in `src`.
- `reference-homepage.html` SHA-256 remains `9D7DC712913D8D0C2C206647EF01C548FF7F80372B039E676FADC11D9715F3AF`.
- `public/images/logo.png` SHA-256 remains `1559388DADCB70E2E7756AC3385AC6B32827E3BA366364D71801A341FCCE998B`.

## Verification limits and future integration

Browser automation was not used. DOM tests simulate layout measurements and gesture events; stylesheet tests inspect responsive rules. Real-device visual appearance, horizontal overflow, zoom, and physical touch behavior still need manual confirmation.

Products, prices, and stock remain mock data as requested. The promise-based bundle service and pure inventory/order helpers are ready for mapping to the confirmed ASP.NET bundle contract. No authentication, purchase submission, or server-side reservation behavior was invented. Production checkout must revalidate pricing and stock against the server.
