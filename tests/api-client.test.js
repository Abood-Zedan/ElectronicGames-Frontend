import test from "node:test";
import axios from "axios";
import assert from "node:assert/strict";
import { createApiClient } from "../src/api/apiClient.js";
import { ApiError, isAbortError } from "../src/api/ApiError.js";

const baseUrl = "https://api.example.test";
const productPath = "api/customer/Products/GetAll";
const mergePath = "api/customer/Cart/Merge";
const envelope = (data, overrides = {}) => ({
  success: true,
  statusCode: 200,
  errorCode: null,
  message: null,
  data,
  ...overrides,
});
const textResponse = (data, status = 200, type = "text/plain") => ({
  data,
  status,
  statusText: "",
  headers: axios.AxiosHeaders.from({ "Content-Type": type }),
});
const json = (payload, status = 200) =>
  textResponse(JSON.stringify(payload), status, "application/json");
function stubClient(respond, options = {}) {
  const calls = [];
  const client = createApiClient({
    baseUrl,
    adapter: async (config) => {
      calls.push({ url: config.url, config });
      return { ...(await respond(config.url, config)), config };
    },
    ...options,
  });
  return { client, calls };
}

test("API envelopes and encoded filters preserve pagination metadata", async () => {
  const page = { items: [], page: 1, pageSize: 12, totalCount: 0 };
  const { client, calls } = stubClient(() => json(envelope(page)));
  assert.deepEqual(
    await client.get("api/customer/Bundles/GetAll", {
      query: {
        Search: "console & controller",
        PageNumber: 1,
        CategoryId: null,
      },
    }),
    { data: page, status: 200, message: null },
  );
  const url = new URL(calls[0].url);
  assert.equal(url.searchParams.get("Search"), "console & controller");
  assert.equal(url.searchParams.get("PageNumber"), "1");
  assert.equal(url.searchParams.has("CategoryId"), false);
  assert.equal(calls[0].config.withCredentials, false);
  assert.equal(calls[0].config.maxRedirects, 0);
  assert.equal(calls[0].config.headers.has("Authorization"), false);
});

test("configuration resolves lazily and retains a configured base path", async () => {
  let reads = 0;
  const { client, calls } = stubClient(() => json(envelope([])), {
    baseUrl: () => {
      reads++;
      return baseUrl + "/backend/";
    },
  });
  assert.equal(reads, 0);
  await client.get("/" + productPath);
  assert.equal(reads, 1);
  assert.equal(calls[0].url, baseUrl + "/backend/" + productPath);
});

test("public requests omit JWTs and protected calls read the current token", async () => {
  let token = "first-token";
  const { client, calls } = stubClient(() => json(envelope([])), {
    getAccessToken: () => token,
  });
  await client.get(productPath, { headers: { Authorization: "Bearer stale" } });
  assert.equal(calls[0].config.headers.has("Authorization"), false);
  await client.get("api/customer/Cart/Get", { auth: true });
  token = "second-token";
  await client.get("api/customer/Cart/Get", { auth: true });
  assert.equal(
    calls[1].config.headers.get("Authorization"),
    "Bearer first-token",
  );
  assert.equal(
    calls[2].config.headers.get("Authorization"),
    "Bearer second-token",
  );
  client.setAccessTokenProvider(() => null);
  await assert.rejects(client.get("api/customer/Cart/Get", { auth: true }), {
    kind: "auth",
    status: 401,
    code: "AUTH_REQUIRED",
    outcomeUnknown: false,
  });
  assert.equal(calls.length, 3);
});

test("foreign origins and endpoint traversal cannot leak JWTs", async () => {
  const { client, calls } = stubClient(() => json(envelope([])), {
    getAccessToken: () => "private-token",
  });
  for (const path of [
    "https://other.example/api/Get",
    "//other.example/api/Get",
    "api/../../other",
    "api/../other",
    "api/\\other",
    "api/Get#fragment",
  ]) {
    await assert.rejects(client.get(path, { auth: true }), {
      kind: "configuration",
    });
  }
  assert.equal(calls.length, 0);
});

test("JSON bodies and multipart uploads use correct transport encoding", async () => {
  const { client, calls } = stubClient(() => json(envelope("Saved")));
  const credentials = {
    emailOrPhoneNumber: "test@example.test",
    password: "test-only",
  };
  await client.post("api/identity/Account/Login", credentials);
  assert.equal(calls[0].config.headers.get("Content-Type"), "application/json");
  assert.deepEqual(JSON.parse(calls[0].config.data), credentials);
  const body = new FormData();
  body.append("Name", "Test upload");
  await client.post("api/admin/Brands/Create", body, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  assert.equal(calls[1].config.data, body);
  assert.equal(calls[1].config.headers.has("Content-Type"), false);
});

test("HTTP methods and omitted bodies are retained", async () => {
  const { client, calls } = stubClient(() => textResponse("", 204));
  await client.put("api/customer/Cart/UpdateItem/1", { count: 2 });
  await client.patch("api/customer/Account/Profile", { fullName: "Test" });
  const result = await client.delete("api/customer/Wishlist/RemoveItem/1");
  assert.deepEqual(
    calls.map(({ config }) => config.method),
    ["put", "patch", "delete"],
  );
  assert.equal(calls[2].config.data, undefined);
  assert.deepEqual(result, { data: null, status: 204, message: null });
});

test("identity string responses and accepted profile changes retain their status", async () => {
  for (const response of [
    json("Registration successful"),
    textResponse("Registration successful", 200, "text/plain; charset=utf-8"),
  ]) {
    const { client } = stubClient(() => response);
    assert.equal(
      (await client.post("api/identity/Account/Register", {})).data,
      "Registration successful",
    );
  }
  const { client } = stubClient(() => json(envelope({}), 202));
  assert.equal(
    (await client.patch("api/superadmin/Account/Profile", {})).status,
    202,
  );
});

test("empty catalog errors never become mock or empty fallbacks", async () => {
  const { client } = stubClient(() =>
    json(
      envelope(null, {
        success: false,
        statusCode: 404,
        errorCode: "Products is empty",
        message: "...",
      }),
      404,
    ),
  );
  await assert.rejects(client.get(productPath), {
    kind: "http",
    status: 404,
    code: "Products is empty",
    outcomeUnknown: false,
  });
});

test("validation errors, 401 and 403 retain backend details without retries", async () => {
  for (const status of [400, 401, 403]) {
    const errors = { PhoneNumber: ["Required"] };
    const { client, calls } = stubClient(() =>
      json({ title: "Validation failed", errors }, status),
    );
    await assert.rejects(
      client.post("api/identity/Account/Register", {}),
      (error) => {
        assert.ok(error instanceof ApiError);
        assert.equal(error.status, status);
        assert.deepEqual(error.details, errors);
        assert.equal(error.outcomeUnknown, false);
        return true;
      },
    );
    assert.equal(calls.length, 1);
  }
});

test("a failure envelope inside HTTP 200 is still an error", async () => {
  const { client } = stubClient(() =>
    json(
      envelope(null, {
        success: false,
        statusCode: 400,
        errorCode: "INVALID_REQUEST",
        message: "Invalid request",
      }),
    ),
  );
  await assert.rejects(client.get(productPath), {
    kind: "api",
    code: "INVALID_REQUEST",
  });
});

test("HTML and malformed JSON never become successful API data", async () => {
  for (const text of ["<html>Gateway response</html>", '{"success":']) {
    const { client } = stubClient(() =>
      textResponse(text, 200, "application/json"),
    );
    await assert.rejects(client.post(mergePath, {}), {
      kind: "protocol",
      outcomeUnknown: true,
    });
  }
});

test("server failures and ambiguous merge conflicts do not prove a rollback", async () => {
  for (const status of [500, 502, 503]) {
    const { client, calls } = stubClient(() =>
      textResponse("Gateway failure", status),
    );
    await assert.rejects(client.post(mergePath, {}), {
      status,
      outcomeUnknown: true,
    });
    assert.equal(calls.length, 1);
  }
  const { client, calls } = stubClient(() =>
    json(
      envelope(null, {
        success: false,
        statusCode: 409,
        errorCode: "CART_MERGE_CONFLICT",
        message: "Merge outcome could not be confirmed.",
      }),
      409,
    ),
  );
  await assert.rejects(client.post(mergePath, {}), {
    status: 409,
    outcomeUnknown: true,
  });
  assert.equal(calls.length, 1);
});

test("network failures never replay additive cart merges", async () => {
  const { client, calls } = stubClient(() => {
    throw new TypeError("Offline");
  });
  await assert.rejects(client.post(mergePath, {}), {
    kind: "network",
    outcomeUnknown: true,
  });
  assert.equal(calls.length, 1);
  await assert.rejects(client.get(productPath), {
    kind: "network",
    outcomeUnknown: false,
  });
  assert.equal(calls.length, 2);
});

function waitForAbort(_url, { signal }) {
  return new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), {
      once: true,
    });
  });
}

test("pre-aborted requests do not reach the transport", async () => {
  const controller = new AbortController();
  controller.abort();
  const { client, calls } = stubClient(() => json(envelope([])));
  await assert.rejects(
    client.post(mergePath, {}, { signal: controller.signal }),
    (error) => {
      assert.ok(isAbortError(error));
      assert.equal(error.outcomeUnknown, false);
      return true;
    },
  );
  assert.equal(calls.length, 0);
});

test("caller cancellation aborts in-flight requests without replaying them", async () => {
  const controller = new AbortController();
  let started;
  const ready = new Promise((resolve) => {
    started = resolve;
  });
  const { client, calls } = stubClient((url, config) => {
    started();
    return waitForAbort(url, config);
  });
  const pending = client.post(mergePath, {}, { signal: controller.signal });
  await ready;
  controller.abort();
  await assert.rejects(pending, {
    name: "AbortError",
    kind: "aborted",
    outcomeUnknown: true,
  });
  assert.equal(calls.length, 1);
});

test("request deadlines abort transport and preserve ambiguous mutation status", async () => {
  const { client, calls } = stubClient(waitForAbort, { timeoutMs: 10 });
  await assert.rejects(client.post(mergePath, {}), {
    kind: "timeout",
    outcomeUnknown: true,
  });
  assert.equal(calls[0].config.signal.aborted, true);
  assert.equal(calls.length, 1);
});

test("deadlines cover adapter completion and caller abort listeners are removed", async () => {
  const controller = new AbortController();
  let removed = 0;
  const remove = controller.signal.removeEventListener.bind(controller.signal);
  controller.signal.removeEventListener = (...args) => {
    removed++;
    remove(...args);
  };
  const { client } = stubClient(waitForAbort, { timeoutMs: 10 });
  await assert.rejects(
    client.post(mergePath, {}, { signal: controller.signal }),
    {
      kind: "timeout",
      outcomeUnknown: true,
    },
  );
  assert.equal(removed, 1);
});

test("bad configuration cannot silently request the frontend host", async () => {
  const { client, calls } = stubClient(() => json(envelope([])), {
    baseUrl: "",
  });
  await assert.rejects(client.get(productPath), { kind: "configuration" });
  assert.equal(calls.length, 0);
});

test("Axios timeout codes and cancellation map to structured mutation errors", async () => {
  for (const code of ["ETIMEDOUT", "ECONNABORTED"]) {
    const { client, calls } = stubClient((_url, config) => {
      throw new axios.AxiosError("Timeout", code, config);
    });
    await assert.rejects(client.post(mergePath, {}), {
      kind: "timeout",
      outcomeUnknown: true,
    });
    assert.equal(calls.length, 1);
  }
  const { client, calls } = stubClient((_url, config) => {
    throw new axios.CanceledError("Canceled", config);
  });
  await assert.rejects(client.post(mergePath, {}), {
    name: "AbortError",
    kind: "aborted",
    outcomeUnknown: true,
  });
  assert.equal(calls.length, 1);
});

test("cancellation during Axios interception does not dispatch or mark the mutation uncertain", async () => {
  const controller = new AbortController();
  const { client, calls } = stubClient(() => json(envelope([])), {
    getAccessToken: () => {
      controller.abort();
      return "unused-token";
    },
  });
  await assert.rejects(
    client.post(mergePath, {}, { auth: true, signal: controller.signal }),
    {
      kind: "aborted",
      outcomeUnknown: false,
    },
  );
  assert.equal(calls.length, 0);
});

test("Axios instances isolate JWT providers without altering global defaults", async () => {
  const original = axios.defaults.headers.common.Authorization;
  const first = stubClient(() => json(envelope([])), {
    getAccessToken: () => "first",
  });
  const second = stubClient(() => json(envelope([])), {
    getAccessToken: () => "second",
  });
  await Promise.all([
    first.client.get("api/customer/Cart/Get", { auth: true }),
    second.client.get("api/customer/Cart/Get", { auth: true }),
  ]);
  assert.equal(
    first.calls[0].config.headers.get("Authorization"),
    "Bearer first",
  );
  assert.equal(
    second.calls[0].config.headers.get("Authorization"),
    "Bearer second",
  );
  assert.equal(axios.defaults.headers.common.Authorization, original);
});

test("invalid deadlines and unserializable JSON fail before Axios sends a request", async () => {
  const { client, calls } = stubClient(() => json(envelope([])));
  for (const timeoutMs of [-1, NaN, Infinity]) {
    await assert.rejects(client.get(productPath, { timeoutMs }), {
      kind: "configuration",
    });
  }
  const cyclic = {};
  cyclic.self = cyclic;
  await assert.rejects(client.post(mergePath, cyclic), {
    kind: "configuration",
    outcomeUnknown: false,
  });
  assert.equal(calls.length, 0);
});
