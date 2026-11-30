import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeShopifyApiVersion, normalizeShopifyStoreDomain, onRequest, type ShopifyEnvironment } from "../../../functions/api/shopify";

const env: ShopifyEnvironment = {
  SHOPIFY_STORE_DOMAIN: "08iag9-ay.myshopify.com",
  SHOPIFY_STOREFRONT_ACCESS_TOKEN: "public-storefront-token-test-value",
  SHOPIFY_API_VERSION: "2026-10",
};

const fetchMock = vi.fn();

function makeRequest(body: string, headers: Record<string, string> = {}) {
  return new Request("https://isth.in/api/shopify", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://isth.in", ...headers },
    body,
  });
}

describe("Shopify Pages Function proxy", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("normalizes only bare myshopify hosts and quarterly API versions", () => {
    expect(normalizeShopifyStoreDomain("08iag9-ay.myshopify.com")).toBe("08iag9-ay.myshopify.com");
    expect(normalizeShopifyStoreDomain("https://08iag9-ay.myshopify.com/")).toBeNull();
    expect(normalizeShopifyStoreDomain("08ia9g-ay.myshopify.com/store")).toBeNull();
    expect(normalizeShopifyApiVersion("2026-10")).toBe("2026-10");
    expect(normalizeShopifyApiVersion("2026-08")).toBeNull();
  });

  it("forwards validated same-origin GraphQL using the public Storefront header", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ data: { shop: { name: "ISTH" } } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }));

    const response = await onRequest({ request: makeRequest(JSON.stringify({ query: "query { shop { name } }", variables: {} })), env });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = new Headers(init.headers);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { shop: { name: "ISTH" } } });
    expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(url).toBe("https://08iag9-ay.myshopify.com/api/2026-10/graphql.json");
    expect(headers.get("X-Shopify-Storefront-Access-Token")).toBe("public-storefront-token-test-value");
    expect(headers.has("X-Shopify-Access-Token")).toBe(false);
    expect(init.redirect).toBe("error");
    expect(init.cache).toBe("no-store");
  });

  it("rejects cross-origin requests without contacting Shopify", async () => {
    const response = await onRequest({
      request: makeRequest(JSON.stringify({ query: "query { shop { name } }" }), { Origin: "https://evil.example" }),
      env,
    });

    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON, non-GraphQL bodies, and unsupported methods", async () => {
    const malformed = await onRequest({ request: makeRequest("{"), env });
    const invalid = await onRequest({ request: makeRequest(JSON.stringify({ query: "" })), env });
    const get = await onRequest({ request: new Request("https://isth.in/api/shopify"), env });

    expect(malformed.status).toBe(400);
    expect(invalid.status).toBe(400);
    expect(get.status).toBe(405);
    expect(get.headers.get("Allow")).toBe("POST");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns a safe configuration error when runtime bindings are absent", async () => {
    const response = await onRequest({
      request: makeRequest(JSON.stringify({ query: "query { shop { name } }" })),
      env: {},
    });

    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("public-storefront-token-test-value");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("preserves Shopify HTTP errors without exposing runtime credentials", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ errors: [{ message: "Storefront access denied" }] }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    }));

    const response = await onRequest({ request: makeRequest(JSON.stringify({ query: "query { shop { name } }" })), env });

    expect(response.status).toBe(401);
    const responseText = await response.text();
    expect(JSON.parse(responseText)).toEqual({ errors: [{ message: "Storefront access denied" }] });
    expect(responseText).not.toContain("public-storefront-token-test-value");
  });
});
