import axios from "axios";
import { getApiBaseUrl, normalizeApiBaseUrl } from "../config/api.js";
import { ApiError } from "./ApiError.js";

function requestUrl(baseUrl, path, query) {
  if (
    typeof path !== "string" ||
    !/^\/?api\//.test(path) ||
    /[\\#\s]/.test(path)
  ) {
    throw new Error("Use a relative api/ endpoint path.");
  }
  const base = new URL(normalizeApiBaseUrl(baseUrl) + "/");
  const url = new URL(path.replace(/^\//, ""), base);
  if (
    url.origin !== base.origin ||
    !url.pathname.startsWith(base.pathname + "api/")
  ) {
    throw new Error("The endpoint must remain inside the configured API base.");
  }
  for (const [key, value] of Object.entries(query || {})) {
    if (value === null || value === undefined) continue;
    for (const entry of Array.isArray(value) ? value : [value]) {
      url.searchParams.append(key, String(entry));
    }
  }
  return url.href;
}

function isFormData(value) {
  return typeof FormData !== "undefined" && value instanceof FormData;
}

// A class instance retains its identity through Axios configuration merging.
class RequestState {
  constructor(method) {
    this.mutation = !["GET", "HEAD", "OPTIONS"].includes(method);
    this.controller = new AbortController();
    this.dispatched = false;
    this.timedOut = false;
  }
}

function normalizeResponse(response) {
  const { status, config } = response;
  const mutation = config.apiState.mutation;
  const ok = status >= 200 && status < 300;
  let payload = null;
  if (typeof response.data === "string" && response.data.trim()) {
    try {
      payload = JSON.parse(response.data);
    } catch (cause) {
      const plainText =
        response.headers.get("content-type")?.split(";")[0].trim() ===
        "text/plain";
      if (plainText && ok) payload = response.data;
      else if (!ok) {
        throw new ApiError("Request failed (" + status + ").", {
          status,
          outcomeUnknown: mutation,
        });
      } else {
        throw new ApiError("The API returned an invalid JSON response.", {
          kind: "protocol",
          status,
          cause,
          outcomeUnknown: mutation,
        });
      }
    }
  }
  const envelope =
    payload !== null &&
    typeof payload === "object" &&
    typeof payload.success === "boolean";
  if (!ok || (envelope && !payload.success)) {
    throw new ApiError(
      payload?.message || payload?.title || "Request failed (" + status + ").",
      {
        kind: ok ? "api" : "http",
        status,
        code: payload?.errorCode || null,
        details: payload?.errors || null,
        data: envelope ? payload.data : null,
        outcomeUnknown:
          mutation &&
          (status >= 500 ||
            payload?.statusCode >= 500 ||
            ["CART_MERGE_CONFLICT", "CART_MERGE_UNAVAILABLE"].includes(
              payload?.errorCode,
            )),
      },
    );
  }
  return {
    data: envelope ? payload.data : payload,
    status,
    message: envelope ? (payload.message ?? null) : null,
  };
}

function normalizeError(cause) {
  if (cause instanceof ApiError) return cause;
  const state = cause.config?.apiState;
  const timedOut =
    state?.timedOut || ["ETIMEDOUT", "ECONNABORTED"].includes(cause.code);
  const aborted = axios.isCancel(cause) || state?.controller.signal.aborted;
  return new ApiError(
    timedOut
      ? "Request timed out."
      : aborted
        ? "Request canceled."
        : "Unable to reach the API.",
    {
      kind: timedOut ? "timeout" : aborted ? "aborted" : "network",
      cause,
      outcomeUnknown: Boolean(state?.mutation && state.dispatched),
    },
  );
}

export function createApiClient({
  baseUrl = getApiBaseUrl,
  adapter,
  getAccessToken = () => null,
  timeoutMs = 20000,
} = {}) {
  let tokenProvider = getAccessToken;
  let unauthorizedHandler = null;
  const instance = axios.create({
    // One Axios transport: XHR in browsers, HTTP in Node; no Fetch fallback.
    adapter: async (config) => {
      const transport = axios.getAdapter(adapter ?? ["xhr", "http"], config);
      // Axios supplies a POST default after transformRequest. Let the transport
      // generate the actual multipart boundary rather than sending that default.
      if (isFormData(config.data)) config.headers.delete("Content-Type");
      config.apiState.dispatched = true;
      try {
        return await transport(config);
      } catch (cause) {
        if (cause.config) throw cause;
        throw axios.AxiosError.from(cause, cause.code, config);
      }
    },
    responseType: "text",
    transformRequest: [(data) => data],
    transformResponse: [(data) => data],
    validateStatus: () => true,
    withCredentials: false,
    withXSRFToken: false,
    maxRedirects: 0,
    transitional: { clarifyTimeoutError: true },
  });

  instance.interceptors.request.use((config) => {
    try {
      config.url = requestUrl(
        typeof baseUrl === "function" ? baseUrl() : baseUrl,
        config.url,
        config.apiQuery,
      );
      config.headers.set("Accept", "application/json");
      config.headers.delete("Authorization");
      if (config.apiAuth) {
        const token = tokenProvider();
        if (typeof token !== "string" || !token.trim()) {
          throw new ApiError("Authentication is required.", {
            kind: "auth",
            status: 401,
            code: "AUTH_REQUIRED",
          });
        }
        config.headers.set("Authorization", "Bearer " + token);
      }
      if (isFormData(config.data)) config.headers.delete("Content-Type");
      else if (config.data !== undefined) {
        config.headers.set("Content-Type", "application/json");
      }
      return config;
    } catch (cause) {
      if (cause instanceof ApiError) throw cause;
      throw new ApiError(cause.message, { kind: "configuration", cause });
    }
  });
  instance.interceptors.response.use(response => {
    try { return normalizeResponse(response); }
    catch (error) {
      if (error.status === 401 && response.config.apiAuth) unauthorizedHandler?.();
      throw error;
    }
  });
  // Also handles ApiErrors thrown by response normalization above.
  instance.interceptors.response.use(undefined, (cause) => {
    const error = normalizeError(cause);
    if (error.status === 401 && (cause.config?.apiAuth || error.code === 'AUTH_REQUIRED')) unauthorizedHandler?.();
    return Promise.reject(error);
  });

  function setAccessTokenProvider(provider) {
    if (typeof provider !== "function")
      throw new TypeError("Token provider must be a function.");
    tokenProvider = provider;
  }

  async function request(
    path,
    {
      method = "GET",
      query,
      body,
      headers,
      auth = false,
      signal,
      timeoutMs: requestTimeout = timeoutMs,
    } = {},
  ) {
    if (!Number.isFinite(requestTimeout) || requestTimeout < 0) {
      throw new ApiError("Request timeout must be a nonnegative number.", {
        kind: "configuration",
      });
    }
    if (signal?.aborted) {
      throw new ApiError("Request canceled.", {
        kind: "aborted",
        cause: signal.reason,
      });
    }
    // Encode before Axios merges config: cyclic objects otherwise fail inside
    // Axios before any interceptor can normalize the configuration error.
    let requestBody;
    try {
      requestBody =
        body === undefined || isFormData(body) ? body : JSON.stringify(body);
    } catch (cause) {
      throw new ApiError("The request body must be JSON serializable.", {
        kind: "configuration",
        cause,
      });
    }
    const state = new RequestState(method.toUpperCase());
    const cancel = () => state.controller.abort(signal.reason);
    signal?.addEventListener("abort", cancel, { once: true });
    const timer =
      requestTimeout > 0
        ? setTimeout(() => {
            state.timedOut = true;
            state.controller.abort();
          }, requestTimeout)
        : null;
    try {
      return await instance.request({
        url: path,
        method,
        data: requestBody,
        headers,
        signal: state.controller.signal,
        timeout: requestTimeout,
        apiAuth: auth,
        apiQuery: query,
        apiState: state,
      });
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    }
  }

  // No retries, token refresh, login redirects or mutation replay.
  return {
    request,
    setAccessTokenProvider,
    setUnauthorizedHandler: (handler) => { unauthorizedHandler = handler; },
    get: (path, options) => request(path, { ...options, method: "GET" }),
    post: (path, body, options) =>
      request(path, { ...options, method: "POST", body }),
    put: (path, body, options) =>
      request(path, { ...options, method: "PUT", body }),
    patch: (path, body, options) =>
      request(path, { ...options, method: "PATCH", body }),
    delete: (path, options) => request(path, { ...options, method: "DELETE" }),
  };
}

export const apiClient = createApiClient();
