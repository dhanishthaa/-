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

- Browser-safe Shopify Storefront GraphQL client with environment-based store domain, API version, and public Storefront token.
- Dynamic Shopify product variants, prices, currency, availability, and SKU metadata.
- Shopify Cart API operations: cart creation, line add, line update, line removal, persistent cart ID, subtotal, cart count, and Shopify checkout URL.
- Product-card Add to Bag CTA with real Shopify price and availability when Storefront API is configured.
- Product cards let customers select an available Shopify variant before adding it; when Storefront is not configured, purchase actions are disabled rather than redirected to WhatsApp.
- Product-detail size selection, quantity selector, live price, availability state, Add to Bag, and Buy Now.
- Premium cart drawer in the existing navigation style, automatically opened after a successful add, with item imagery, per-line subtotal, quantity controls, removal, and a link to the full cart.
- Dedicated responsive `/cart/` page backed by Shopify cart data.
- WhatsApp retained as secondary support; it is not used by Add to Bag, Buy Now, or Proceed to Checkout.
- Safe fallback preserved when Storefront credentials are not configured: the current catalogue and existing WhatsApp support continue to work, without fake prices or inventory.

## Required deployment configuration

The connected Admin API is separate from the browser Storefront API. The public store domain is set in the GitHub Pages workflow; use these values in local `.env` only when testing locally:

```text
VITE_SHOPIFY_STORE_DOMAIN=<actual-store-domain>.myshopify.com
VITE_SHOPIFY_STOREFRONT_ACCESS_TOKEN=<public-storefront-token>
VITE_SHOPIFY_API_VERSION=<store-supported-stable-version>
```

Never add an Admin API token, private app token, or service credential to any `VITE_` variable. Payment providers, INR, UPI, COD, taxes, and shipping remain Shopify Admin configuration items and are not claimed active by this code until configured and tested in Shopify checkout.

The checked-in GitHub Actions workflow also deploys a separate copy to `https://dhanishthaa.github.io/-/` (the GitHub Pages configuration has no custom domain). However, the latest main commit has a successful `Cloudflare Pages` check from the Cloudflare Workers and Pages app for project `isth`, and `https://isth.in/` is served by Cloudflare; this confirms pushes to this repository trigger the production Cloudflare Pages integration as well. The public store domain is set to the Admin-confirmed `08iag9-ay.myshopify.com`; the Storefront token and API version remain expected as protected GitHub Actions secrets. Verify the Cloudflare deployment check and the live `isth.in` origin after each push. The public Storefront token was not printed or copied.

## Verification

- Existing baseline notes report a TypeScript check, 56 tests, and production build passing before the current changes.
- Re-run `pnpm check`, `pnpm test`, and `pnpm build` after the current changes before deployment.
- Shopify read-back verified all 10 products and all 20 confirmed SKUs.
- Live Storefront product/cart/checkout testing is pending until the public Storefront token and exact stable API version are configured in the deployment environment.
