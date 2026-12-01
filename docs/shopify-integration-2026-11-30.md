# ISTH Shopify integration report

_Last reviewed: 2026-11-30_

## Shopify Admin work completed

- Existing Shopify store connection was inspected through the authorized Shopify Admin connector.
- Exactly 10 existing products were matched by product identity and existing handles. No duplicate products were created.
- All 10 products were already `ACTIVE`, with two variants each. Existing product descriptions exactly matched the published ISTH website descriptions and note lists, so no unnecessary description rewrite was performed.
- All 20 existing variants were verified after update.
- Prices, inventory quantities, inventory tracking, product status, handles, images, and media were not changed.

## Confirmed SKU sequence

The owner approved the expected pattern for the two inconsistent 10ml SKUs. The verified product sequence is:

| Sequence | Product | 10ml SKU | 30ml SKU |
| ---: | --- | --- | --- |
| 1111 | Kawaii Marshmallow | `ISTH-KM-1111-10` | `ISTH-KM-1111-30` |
| 1112 | Fiery Soul | `ISTH-FS-1112-10` | `ISTH-FS-1112-30` |
| 1113 | First Love | `ISTH-FL-1113-10` | `ISTH-FL-1113-30` |
| 1114 | Cashmere Oud | `ISTH-CO-1114-10` | `ISTH-CO-1114-30` |
| 1115 | Imperial | `ISTH-I-1115-10` | `ISTH-I-1115-30` |
| 1116 | Northern Star | `ISTH-NS-1116-10` | `ISTH-NS-1116-30` |
| 1117 | Velvet Night | `ISTH-VN-1117-10` | `ISTH-VN-1117-30` |
| 1118 | The Ocean | `ISTH-TO-1118-10` | `ISTH-TO-1118-30` |
| 1119 | Orion | `ISTH-O-1119-10` | `ISTH-O-1119-30` |
| 1120 | Sweet Seduction | `ISTH-SS-1120-10` | `ISTH-SS-1120-30` |

The storefront collection uses the same sequence when Shopify commerce data is available.

## Frontend implementation status

Implemented in the existing React/Vite architecture without redesigning the ISTH visual system:

- Browser client sends GraphQL JSON to the same-origin `/api/shopify` route; it no longer constructs a Shopify URL or includes a Shopify token in JavaScript.
- Cloudflare Pages Function validates same-origin POST requests and proxies to the configured Shopify Storefront endpoint using the public `X-Shopify-Storefront-Access-Token` header. It never uses Admin API credentials and does not log token values.
- Shopify product mapping includes live plain-text descriptions, variant prices/currency, optional compare-at prices, availability, and SKU metadata.
- Shopify Cart API operations: cart creation, line add, line update, line removal, persistent cart ID, subtotal, cart count, and Shopify checkout URL.
- Product-card Add to Bag CTA with real Shopify price and availability when Storefront API is configured.
- Product cards let customers select an available Shopify variant before adding it; when Storefront is not configured, purchase actions are disabled rather than redirected to WhatsApp.
- Product-detail size selection, quantity selector, live price, availability state, Add to Bag, and Buy Now.
- Premium cart drawer in the existing navigation style, automatically opened after a successful add, with item imagery, per-line subtotal, quantity controls, removal, and a link to the full cart.
- Dedicated responsive `/cart/` page backed by Shopify cart data.
- WhatsApp retained as secondary support; it is not used by Add to Bag, Buy Now, or Proceed to Checkout.
- The existing catalogue and WhatsApp support remain intact; prices and stock are not invented in the client.

## Required deployment configuration

The connected Admin API is separate from the public Storefront API. Add these as Cloudflare Pages **runtime bindings** for the Production environment (and Preview only if it is used):

```text
SHOPIFY_STORE_DOMAIN=08iag9-ay.myshopify.com
SHOPIFY_STOREFRONT_ACCESS_TOKEN=<public-storefront-token>
SHOPIFY_API_VERSION=2026-10
```

The configured token must be the existing **public Storefront API token**; the function intentionally uses the public Storefront header observed in the existing browser client. Do not use an Admin API token. Remove obsolete `VITE_SHOPIFY_*` build variables from Cloudflare and do not pass Shopify variables into the GitHub Pages build. Supabase remains configured through its existing public VITE variables. Payment providers, INR, UPI, COD, taxes, and shipping remain Shopify Admin configuration items and are not claimed active by this code until configured and tested in Shopify checkout.

The repository also builds a separate static GitHub Pages copy at `https://dhanishthaa.github.io/-/`. GitHub Pages does not execute Cloudflare Pages Functions, so Shopify purchasing is supported on the Cloudflare production site `https://isth.in/`; the GitHub Pages mirror must not receive the Storefront token as a VITE build variable. The Cloudflare Pages Functions directory is the repository-root `functions/` directory, and the Vite static output remains `dist/public`.

## Verification

- Read-only Shopify Admin verification confirms the canonical permanent domain is `08iag9-ay.myshopify.com` (shop name `isth.in`). The host in the initial report, `08ia9g-ay.myshopify.com`, is a different host and returns `404 NOT_FOUND`; its direct browser preflight fails for that reason. The canonical host returns HTTP 200 to the same preflight with `https://isth.in` and the requested Storefront header. The `2026-10` API version has not been shown to be incorrect.
- The connected Admin account lists 10 active ISTH products, each with two variants. This confirms the Admin catalog only; it does not establish that the current deployed Storefront query returns its published products or prices.
- Current production `https://isth.in/` returns HTTP 200. Its served JavaScript calls the same-origin `/api/shopify` route and contains no direct `.myshopify.com` GraphQL endpoint or Shopify token header. After commit `a860432` deployed, the Pages Function still returns `405 Allow: POST` for `OPTIONS` (expected for this POST-only same-origin endpoint) and HTTP 404 with `X-ISTH-Proxy-Stage: upstream_response_read` for a valid same-origin GraphQL POST. This establishes that the proxy is deployed and configured enough to reach Shopify, but its Production store-domain binding is wrong.
- Historical client source used `VITE_SHOPIFY_STOREFRONT_ACCESS_TOKEN` with `X-Shopify-Storefront-Access-Token`, confirming the prior token was used as a public Storefront token, not an Admin token. The current Function expects the non-`VITE_` server-side binding `SHOPIFY_STOREFRONT_ACCESS_TOKEN` and sends that public header. The Cloudflare dashboard could not be inspected because its human-verification challenge did not complete, so existing runtime values could not be confirmed.
- Production catalog, price, cart mutation, persistence, checkout redirect, and live narrow-viewport acceptance checks remain blocked until the Production binding is corrected and the site is redeployed. No order has been placed. Do not declare end-to-end completion until those production checks succeed.

## Production console/CSP deployment verification

Commit `a860432` (`Fix production CSP and GSAP console issues`) was pushed to `origin/main`, and the connected Pages deployment completed successfully on 2026-11-30. The live `/home` document now contains `https://static.cloudflareinsights.com` in `script-src`, retains `https://www.instagram.com`, and contains the matching Cloudflare/Instagram `connect-src` entries. The Cloudflare Insights beacon is present in the deployed HTML, and the fresh stateful-browser console returned no messages: no CSP violations and no GSAP missing-target warnings. The live DOM contains `.home-hero h1` and `.hero-reference-queries`; the obsolete `.hero-description` and `.hero-cta-row` targets are absent, so the guarded animation path is the one used. A fresh desktop screenshot was captured and the existing editorial layout rendered correctly.

## Exact Shopify production blocker and required correction

The live Function is deployed and reaches an upstream Shopify response: `POST https://isth.in/api/shopify` returns HTTP 404 with `X-ISTH-Proxy-Stage: upstream_response_read` and JSON extensions `{stage:"upstream_response", upstreamStatus:404}`. This is not a missing-binding 503, browser CORS failure, authentication response, or GraphQL validation error. Independent no-token checks distinguish the host failure: `https://08ia9g-ay.myshopify.com/api/2026-10/graphql.json` returns Shopify `404 NOT_FOUND`, while the Admin-verified `https://08iag9-ay.myshopify.com/api/2026-10/graphql.json` reaches Shopify and returns `400 Online Store channel is locked`. Therefore the exact production root cause is a stale/incorrect `SHOPIFY_STORE_DOMAIN` value in the Cloudflare Pages Production runtime binding; the deployed 404 matches the wrong host, while the source Function's endpoint construction is correct.

The Cloudflare Pages Production bindings must be set to these values, then the Pages Function must be redeployed or allowed to roll out:

```text
SHOPIFY_STORE_DOMAIN=08iag9-ay.myshopify.com
SHOPIFY_API_VERSION=2026-10
SHOPIFY_STOREFRONT_ACCESS_TOKEN=<existing public Storefront token>
```

The Storefront token was not printed, copied into source, or exposed in diagnostics. The Cloudflare dashboard remained behind a human-verification challenge in this session and no authorized Cloudflare API/wrangler credential was available, so these Production bindings could not be changed from this environment. Until the owner updates them, real product titles, images, prices, variants, pagination, cart, and checkout cannot truthfully be marked verified; the live site currently displays Shopify unavailable for all cards.

The live desktop console and HTML checks passed after deployment. The browser tool available in this session did not expose a mobile viewport/emulation control; responsive mobile behavior was therefore checked through the committed mobile media-query paths and successful production build, but a live narrow-viewport screenshot remains an explicit follow-up after the Production binding correction.

## Checkout password-mode diagnosis — 2026-12-01

After the Production binding was corrected, the live Storefront API was verified through `https://isth.in/api/shopify`: a real product query returned HTTP 200, the First Love variant was available for sale, and a real `cartCreate` mutation returned HTTP 200 with a valid cart ID and Shopify checkout URL on the canonical host `08iag9-ay.myshopify.com`. Following that exact URL redirected to `https://08iag9-ay.myshopify.com/password`, whose page says “Opening soon” and offers “Enter using password”. The repository checkout code therefore generates the correct Shopify checkout URL; the redirect is not caused by React, the cart mutations, or the checkout button.

The authenticated Shopify Admin query `onlineStore { passwordProtection { enabled } }` returned `enabled: true`. The connected Admin schema exposes this value for reading, but its `Mutation` type contains no Online Store password-protection update field, and the connector's documented custom-operation scopes do not include the Online Store channel. No repository workaround or fake login form can bypass this store-wide gate. Customer login is handled by Shopify after the public checkout is reachable; it cannot be reached while Online Store password protection is enabled.

The store owner must launch the store in Shopify Admin: **Online Store > click Private > select Public > Update**. If the control is presented under preferences, use **Online Store > Preferences > Store access**, deactivate private/password protection, and save. Shopify may require completing launch prerequisites such as store setup or business-address information. Once this is done, the same real cart checkout URL should proceed to Shopify checkout, where Shopify's configured customer-account/login and purchasing steps apply. The exact live checkout test was not marked successful while the final destination remained `/password`.
