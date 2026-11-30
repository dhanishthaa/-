export type ShopifyEnvironment = {
  SHOPIFY_STORE_DOMAIN?: string;
  SHOPIFY_STOREFRONT_ACCESS_TOKEN?: string;
  SHOPIFY_API_VERSION?: string;
};

type GraphQLRequestBody = {
  query: string;
  variables?: Record<string, unknown> | null;
  operationName?: string;
};

type RequestContext = {
  request: Request;
  env: ShopifyEnvironment;
};

const MAX_REQUEST_BYTES = 64 * 1024;
const DEFAULT_ERROR_CONTENT_TYPE = "application/json; charset=utf-8";

/** Accept only a bare Shopify permanent store host; never accept a URL or path. */
export function normalizeShopifyStoreDomain(value: string | undefined) {
  const domain = (value ?? "").trim().toLowerCase();
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.myshopify\.com$/.test(domain) ? domain : null;
}

/** Shopify Storefront API versions are released quarterly. */
export function normalizeShopifyApiVersion(value: string | undefined) {
  const version = (value ?? "").trim();
  return /^\d{4}-(01|04|07|10)$/.test(version) ? version : null;
}

function jsonError(status: number, message: string, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify({ errors: [{ message }] }), {
    status,
    headers: {
      "Content-Type": DEFAULT_ERROR_CONTENT_TYPE,
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

async function readBodyWithinLimit(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return { text: "", tooLarge: false, invalidEncoding: false };

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > MAX_REQUEST_BYTES) {
      await reader.cancel();
      return { text: "", tooLarge: true, invalidEncoding: false };
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), tooLarge: false, invalidEncoding: false };
  } catch {
    return { text: "", tooLarge: false, invalidEncoding: true };
  }
}

function validateGraphQLBody(value: unknown): GraphQLRequestBody | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (typeof body.query !== "string" || !body.query.trim() || body.query.length > MAX_REQUEST_BYTES) return null;
  if (body.variables !== undefined && body.variables !== null && (typeof body.variables !== "object" || Array.isArray(body.variables))) return null;
  if (body.operationName !== undefined && (typeof body.operationName !== "string" || body.operationName.length > 256)) return null;

  return {
    query: body.query,
    ...(body.variables === undefined ? {} : { variables: body.variables as Record<string, unknown> | null }),
    ...(body.operationName === undefined ? {} : { operationName: body.operationName as string }),
  };
}

/** Cloudflare Pages route: POST /api/shopify. Browser requests stay same-origin. */
export async function onRequest({ request, env }: RequestContext): Promise<Response> {
  const requestOrigin = request.headers.get("Origin");
  if (requestOrigin) {
    let ownOrigin: string;
    try {
      ownOrigin = new URL(request.url).origin;
    } catch {
      return jsonError(400, "Invalid request URL.");
    }
    if (requestOrigin !== ownOrigin) return jsonError(403, "Cross-origin requests are not allowed.");
  }

  if (request.method !== "POST") return jsonError(405, "Only POST requests are supported.", { Allow: "POST" });
  if ((request.headers.get("Content-Type") ?? "").split(";")[0].trim().toLowerCase() !== "application/json") {
    return jsonError(415, "Content-Type must be application/json.");
  }

  const contentLength = Number(request.headers.get("Content-Length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) return jsonError(413, "Request body is too large.");

  let bodyResult: Awaited<ReturnType<typeof readBodyWithinLimit>>;
  try {
    bodyResult = await readBodyWithinLimit(request);
  } catch {
    return jsonError(400, "Could not read the JSON request body.");
  }
  if (bodyResult.tooLarge) return jsonError(413, "Request body is too large.");
  if (bodyResult.invalidEncoding) return jsonError(400, "Request body must be valid UTF-8 JSON.");

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(bodyResult.text);
  } catch {
    return jsonError(400, "Request body must be valid JSON.");
  }
  const graphqlBody = validateGraphQLBody(parsedBody);
  if (!graphqlBody) return jsonError(400, "A valid GraphQL query and optional variables are required.");

  const storeDomain = normalizeShopifyStoreDomain(env.SHOPIFY_STORE_DOMAIN);
  const apiVersion = normalizeShopifyApiVersion(env.SHOPIFY_API_VERSION);
  const storefrontToken = (env.SHOPIFY_STOREFRONT_ACCESS_TOKEN ?? "").trim();
  if (!storeDomain || !apiVersion || !storefrontToken || storefrontToken.includes("%VITE_")) {
    return jsonError(503, "Shopify Storefront is not configured for this deployment.");
  }

  const endpoint = `https://${storeDomain}/api/${apiVersion}/graphql.json`;
  try {
    // The configured credential must be the public Storefront API token. Do not use an Admin token here.
    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Shopify-Storefront-Access-Token": storefrontToken,
      },
      body: JSON.stringify(graphqlBody),
      redirect: "error",
      cache: "no-store",
    });
    const responseBody = await upstream.text();
    if (responseBody.includes(storefrontToken)) return jsonError(502, "Shopify returned an invalid response.");
    return new Response(responseBody, {
      status: upstream.status,
      headers: {
        "Content-Type": upstream.headers.get("Content-Type") ?? DEFAULT_ERROR_CONTENT_TYPE,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return jsonError(502, "Could not reach the Shopify Storefront API.");
  }
}
