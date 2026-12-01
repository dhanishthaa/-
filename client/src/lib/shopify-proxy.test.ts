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
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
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
    expect(init.redirect).toBe("manual");
    expect(init.cache).toBe("no-store");
    const diagnosticLogs = JSON.stringify(vi.mocked(console.log).mock.calls);
    expect(diagnosticLogs).toContain("https://08iag9-ay.myshopify.com/api/2026-10/graphql.json");
    expect(diagnosticLogs).not.toContain("public-storefront-token-test-value");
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
    expect(JSON.parse(responseText).errors[0]).toMatchObject({
      message: "Shopify Storefront API returned HTTP 401. Storefront access denied",
      extensions: { stage: "upstream_response", upstreamStatus: 401 },
    });
    expect(responseText).not.toContain("public-storefront-token-test-value");
  });

  it("wraps upstream gateway errors as safe JSON and correlates logs without exposing the token", async () => {
    fetchMock.mockResolvedValue(new Response("error code: 502", {
      status: 502,
      headers: { "Content-Type": "text/plain; charset=UTF-8" },
    }));
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await onRequest({
      request: makeRequest(JSON.stringify({ query: "query ProductProbe { products(first: 1) { nodes { title } } }" }), { "cf-ray": "test-ray-id" }),
      env,
    });
    const responseText = await response.text();
    const payload = JSON.parse(responseText);

    expect(response.status).toBe(502);
    expect(response.headers.get("Content-Type")).toContain("application/json");
    expect(response.headers.get("X-ISTH-Request-ID")).toBe("test-ray-id");
    expect(payload.errors[0]).toMatchObject({
      message: "Shopify Storefront API returned HTTP 502. error code: 502",
      extensions: { stage: "upstream_response", requestId: "test-ray-id", upstreamStatus: 502 },
    });
    expect(responseText).not.toContain("public-storefront-token-test-value");
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain("public-storefront-token-test-value");
  });

  it("returns a correlated JSON 502 when the upstream fetch itself rejects", async () => {
    fetchMock.mockRejectedValue(new TypeError(`synthetic network failure ${env.SHOPIFY_STOREFRONT_ACCESS_TOKEN}`));
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await onRequest({
      request: makeRequest(JSON.stringify({ query: "query ProductProbe { products(first: 1) { nodes { title } } }" }), { "cf-ray": "fetch-ray-id" }),
      env,
    });
    const payload = await response.json();

    expect(response.status).toBe(502);
    expect(response.headers.get("X-ISTH-Request-ID")).toBe("fetch-ray-id");
    expect(payload.errors[0]).toMatchObject({
      message: "Could not reach the Shopify Storefront API.",
      extensions: { stage: "upstream_fetch", requestId: "fetch-ray-id", failureType: "network", errorName: "TypeError" },
    });
    expect(payload.errors[0].extensions.errorMessage).not.toContain(env.SHOPIFY_STOREFRONT_ACCESS_TOKEN);
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain("public-storefront-token-test-value");
    expect(JSON.stringify(payload)).not.toContain("public-storefront-token-test-value");
  });

  it("aborts a stalled upstream fetch and returns a correlated JSON timeout", async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    let notifyStarted!: () => void;
    const started = new Promise<void>((resolve) => { notifyStarted = resolve; });
    fetchMock.mockImplementation((_url: string, init: RequestInit) => {
      signal = init.signal as AbortSignal;
      notifyStarted();
      return new Promise((_resolve, reject) => {
        signal?.addEventListener("abort", () => reject(signal?.reason), { once: true });
      });
    });

    const responsePromise = onRequest({
      request: makeRequest(JSON.stringify({ query: "query ProductProbe { products(first: 1) { nodes { title } } }" }), { "cf-ray": "timeout-ray-id" }),
      env,
    });
    await started;
    await vi.advanceTimersByTimeAsync(15_000);
    const response = await responsePromise;
    const payload = await response.json();

    expect(signal?.aborted).toBe(true);
    expect(response.status).toBe(504);
    expect(response.headers.get("X-ISTH-Request-ID")).toBe("timeout-ray-id");
    expect(payload.errors[0]).toMatchObject({
      message: "Shopify Storefront API request timed out.",
      extensions: { stage: "upstream_fetch", requestId: "timeout-ray-id", failureType: "timeout" },
    });
  });

  it("converts unexpected binding-read exceptions into a correlated JSON 500", async () => {
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    const brokenEnv = new Proxy({} as ShopifyEnvironment, {
      get() { throw new Error("synthetic binding-read failure"); },
    });

    const response = await onRequest({ request: makeRequest(JSON.stringify({ query: "query { shop { name } }" }), { "cf-ray": "exception-ray-id" }), env: brokenEnv });
    const payload = await response.json();

    expect(response.status).toBe(500);
    expect(response.headers.get("X-ISTH-Request-ID")).toBe("exception-ray-id");
    expect(payload.errors[0]).toMatchObject({
      message: "Shopify proxy failed during binding_validation.",
      extensions: { stage: "binding_validation", requestId: "exception-ray-id" },
    });
    expect(JSON.stringify(errorLog.mock.calls)).toContain("unhandled_proxy_exception");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
