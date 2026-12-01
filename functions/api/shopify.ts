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
const UPSTREAM_TIMEOUT_MS = 15_000;
/** Accept only a bare Shopify permanent store host; never accept a URL or path. */
export function normalizeShopifyStoreDomain(value: string | undefined) {
  if (typeof value !== "string") return null;
  const domain = value.trim().toLowerCase();
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.myshopify\.com$/.test(domain) ? domain : null;
}

/** Shopify Storefront API versions are released quarterly. */
export function normalizeShopifyApiVersion(value: string | undefined) {
  if (typeof value !== "string") return null;
  const version = value.trim();
  return /^\d{4}-(01|04|07|10)$/.test(version) ? version : null;
}

function jsonError(status: number, message: string, headers: Record<string, string> = {}, extensions?: Record<string, string | number | boolean>) {
  return new Response(JSON.stringify({ errors: [{ message, ...(extensions ? { extensions } : {}) }] }), {
    status,
    headers: {
      "Content-Type": DEFAULT_ERROR_CONTENT_TYPE,
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

function responseHeaders(requestId: string, stage: string) {
  return {
    "X-ISTH-Request-ID": requestId,
    "X-ISTH-Proxy-Stage": stage,
  };
}

function redactDiagnosticText(value: string, token: string) {
  let safe = token ? value.split(token).join("[REDACTED]") : value;
  safe = safe
    .replace(/(x-shopify-storefront-access-token\s*[:=]\s*)[^\s,;"']+/gi, "$1[REDACTED]")
    .replace(/(authorization\s*:\s*bearer\s+)[^\s,;"']+/gi, "$1[REDACTED]")
    .replace(/((?:access[_-]?token|token)\s*[=:]\s*)[^\s&;"'<>]+/gi, "$1[REDACTED]");
  return safe.slice(0, 800);
}

function upstreamMessage(body: string, token: string) {
  const safeBody = redactDiagnosticText(body, token);
  try {
    const parsed = JSON.parse(safeBody) as { errors?: Array<{ message?: unknown }>; message?: unknown };
    const messages = parsed.errors?.map((error) => error.message).filter((message): message is string => typeof message === "string");
    if (messages?.length) return messages.join("; ").slice(0, 400);
    if (typeof parsed.message === "string") return parsed.message.slice(0, 400);
  } catch {
    // Non-JSON upstream responses are reduced to a short text-only diagnostic below.
  }
  return safeBody
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 400);
}

function safeErrorFields(error: unknown, token: string) {
  const name = error instanceof Error ? error.name : "Error";
  const message = error instanceof Error ? error.message : String(error);
  return { errorName: name.slice(0, 80), errorMessage: redactDiagnosticText(message, token).slice(0, 400) };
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
  const requestId = request.headers.get("cf-ray") ?? "unavailable";
  let stage = "request_received";
  let storefrontToken = "";
  const log = (level: "log" | "warn" | "error", event: string, details: Record<string, unknown> = {}) => {
    console[level]("[ISTH Shopify]", { event, requestId, stage, ...details });
  };

  try {
    log("log", "request_received", { method: request.method, path: new URL(request.url).pathname });
    stage = "origin_validation";
    const requestOrigin = request.headers.get("Origin");
    if (requestOrigin) {
      let ownOrigin: string;
      try {
        ownOrigin = new URL(request.url).origin;
      } catch {
        log("warn", "invalid_request_url");
        return jsonError(400, "Invalid request URL.", responseHeaders(requestId, stage), { stage, requestId });
      }
      if (requestOrigin !== ownOrigin) {
        log("warn", "cross_origin_rejected");
        return jsonError(403, "Cross-origin requests are not allowed.", responseHeaders(requestId, stage), { stage, requestId });
      }
    }

    stage = "method_validation";
    if (request.method !== "POST") return jsonError(405, "Only POST requests are supported.", { Allow: "POST", ...responseHeaders(requestId, stage) }, { stage, requestId });
    if ((request.headers.get("Content-Type") ?? "").split(";")[0].trim().toLowerCase() !== "application/json") {
      return jsonError(415, "Content-Type must be application/json.", responseHeaders(requestId, stage), { stage, requestId });
    }

    stage = "body_validation";
    const contentLength = Number(request.headers.get("Content-Length") ?? 0);
    if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) return jsonError(413, "Request body is too large.", responseHeaders(requestId, stage), { stage, requestId });
    const bodyResult = await readBodyWithinLimit(request);
    if (bodyResult.tooLarge) return jsonError(413, "Request body is too large.", responseHeaders(requestId, stage), { stage, requestId });
    if (bodyResult.invalidEncoding) return jsonError(400, "Request body must be valid UTF-8 JSON.", responseHeaders(requestId, stage), { stage, requestId });

    stage = "body_parsing";
    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(bodyResult.text);
    } catch {
      return jsonError(400, "Request body must be valid JSON.", responseHeaders(requestId, stage), { stage, requestId });
    }
    const graphqlBody = validateGraphQLBody(parsedBody);
    if (!graphqlBody) return jsonError(400, "A valid GraphQL query and optional variables are required.", responseHeaders(requestId, stage), { stage, requestId });
    log("log", "request_validated", { operationName: graphqlBody.operationName ?? "unnamed" });

    stage = "binding_validation";
    const bindings = env && typeof env === "object" ? env : {};
    const storeDomain = normalizeShopifyStoreDomain(bindings.SHOPIFY_STORE_DOMAIN);
    const apiVersion = normalizeShopifyApiVersion(bindings.SHOPIFY_API_VERSION);
    storefrontToken = typeof bindings.SHOPIFY_STOREFRONT_ACCESS_TOKEN === "string" ? bindings.SHOPIFY_STOREFRONT_ACCESS_TOKEN.trim() : "";
    const missingBindings = [
      ...(!storeDomain ? ["SHOPIFY_STORE_DOMAIN"] : []),
      ...(!apiVersion ? ["SHOPIFY_API_VERSION"] : []),
      ...(!storefrontToken || storefrontToken.includes("%VITE_") ? ["SHOPIFY_STOREFRONT_ACCESS_TOKEN"] : []),
    ];
    log(missingBindings.length ? "error" : "log", "binding_validation_complete", {
      configured: missingBindings.length === 0,
      missingBindings,
      domainValid: Boolean(storeDomain),
      apiVersionValid: Boolean(apiVersion),
      tokenPresent: Boolean(storefrontToken) && !storefrontToken.includes("%VITE_"),
    });
    if (missingBindings.length) {
      return jsonError(503, "Shopify Storefront is not configured for this deployment.", responseHeaders(requestId, stage), { stage, requestId, missingBindings: missingBindings.join(",") });
    }

    stage = "upstream_fetch";
    const endpoint = `https://${storeDomain}/api/${apiVersion}/graphql.json`;
    const startedAt = Date.now();
    log("log", "upstream_request_started", { endpoint, storeDomain, apiVersion });
    let upstream: Response;
    let responseBody: string;
    const timeoutController = new AbortController();
    const timeoutId = setTimeout(() => timeoutController.abort(), UPSTREAM_TIMEOUT_MS);
    try {
      upstream = await fetch(endpoint, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          "X-Shopify-Storefront-Access-Token": storefrontToken,
        },
        body: JSON.stringify(graphqlBody),
        redirect: "manual",
        cache: "no-store",
        signal: timeoutController.signal,
      });
      stage = "upstream_response_read";
      responseBody = await upstream.text();
    } catch (error) {
      const failedStage = stage;
      const timedOut = timeoutController.signal.aborted;
      const failureType = timedOut ? "timeout" : "network";
      const errorFields = safeErrorFields(error, storefrontToken);
      log("error", "upstream_fetch_failed", { ...errorFields, durationMs: Date.now() - startedAt, failureType, timeoutMs: UPSTREAM_TIMEOUT_MS });
      return jsonError(
        timedOut ? 504 : 502,
        timedOut ? "Shopify Storefront API request timed out." : "Could not reach the Shopify Storefront API.",
        responseHeaders(requestId, failedStage),
        { stage: failedStage, requestId, failureType, errorName: errorFields.errorName, errorMessage: errorFields.errorMessage },
      );
    } finally {
      clearTimeout(timeoutId);
    }

    const contentType = upstream.headers.get("Content-Type") ?? DEFAULT_ERROR_CONTENT_TYPE;
    const durationMs = Date.now() - startedAt;
    if (responseBody.includes(storefrontToken)) {
      log("error", "upstream_response_redacted", { upstreamStatus: upstream.status, durationMs, contentType, reason: "credential_echo" });
      return jsonError(502, "Shopify returned an invalid response.", responseHeaders(requestId, stage), { stage, requestId, upstreamStatus: upstream.status });
    }

    if (!upstream.ok) {
      const detail = upstreamMessage(responseBody, storefrontToken);
      log("error", "upstream_http_error", { upstreamStatus: upstream.status, durationMs, contentType, message: detail });
      const status = upstream.status >= 500 ? 502 : upstream.status;
      const message = `Shopify Storefront API returned HTTP ${upstream.status}.${detail ? ` ${detail}` : ""}`;
      return jsonError(status, message, responseHeaders(requestId, stage), { stage: "upstream_response", requestId, upstreamStatus: upstream.status });
    }

    try {
      JSON.parse(responseBody);
    } catch {
      const detail = upstreamMessage(responseBody, storefrontToken);
      log("error", "upstream_non_json_response", { upstreamStatus: upstream.status, durationMs, contentType, message: detail });
      return jsonError(502, `Shopify returned a non-JSON response with HTTP ${upstream.status}.${detail ? ` ${detail}` : ""}`, responseHeaders(requestId, stage), { stage: "upstream_response", requestId, upstreamStatus: upstream.status });
    }

    log("log", "upstream_success", { upstreamStatus: upstream.status, durationMs, contentType });
    return new Response(responseBody, {
      status: upstream.status,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "no-store",
        ...responseHeaders(requestId, "complete"),
      },
    });
  } catch (error) {
    const errorFields = safeErrorFields(error, storefrontToken);
    log("error", "unhandled_proxy_exception", errorFields);
    return jsonError(500, `Shopify proxy failed during ${stage}.`, responseHeaders(requestId, stage), { stage, requestId });
  }
}
