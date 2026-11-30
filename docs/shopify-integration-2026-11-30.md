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

- Root cause: `08ia9g-ay.myshopify.com` was a mistyped host. The Shopify-confirmed permanent domain is `08iag9-ay.myshopify.com`. The typo host's `OPTIONS` response was HTTP 404; the corrected host's preflight was HTTP 200 with the required origin, methods, and headers. The correction alone did not fix the live site because its JS bundle still used the typo.
- A production-origin GraphQL query from `https://isth.in` to `https://08iag9-ay.myshopify.com/api/2026-10/graphql.json` returned HTTP 200 with 10 products, descriptions, 10 images, 20 variants, INR prices and availability. The `compareAtPrice` field was accepted; no existing variant currently has a compare-at value. Nineteen variants reported `availableForSale: true`. The public Storefront token was used internally and was not printed or saved.
- Direct Storefront Cart API testing succeeded without placing an order: First Love 10ml at ₹1,099 was created, quantity increased to 2 (subtotal ₹2,198), updated to 3 (subtotal ₹3,297), then removed (empty cart). Shopify returned a secure checkout URL on the corrected store domain. This verifies the direct API only; it does not verify the new same-origin proxy or production UI/cart flow.
- Local checks passed after the latest code changes: 66 tests, `pnpm check`, `pnpm build`, and `node scripts/prepare-github-pages.mjs`. The prepared browser assets contained no actual Shopify host, Storefront auth header, or `VITE_SHOPIFY` value. A generic `myshopify.com` string appears only in an unrelated runtime navigation detector embedded in HTML; no Shopify endpoint or token is included in the app assets.
- The live site still serves the old bundle and shows “Shopify unavailable.” The Pages Function has not yet been pushed/deployed and its production bindings have not been confirmed. After deployment and binding configuration, test the same-origin proxy, real catalogue, descriptions/prices/variants/images, cart persistence and mutations, subtotal, Buy Now, and checkout target through the actual production UI on desktop and mobile. Do not place an order or claim completion before those tests succeed.
