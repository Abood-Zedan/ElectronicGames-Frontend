import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createApiClient } from "../src/api/apiClient.js";

const execute = promisify(execFile);
const mergePath = "api/customer/Cart/Merge";
function send(response, data, status = 200) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(
    JSON.stringify({
      success: true,
      statusCode: status,
      message: null,
      errorCode: null,
      data,
    }),
  );
}
async function localServer(t, handler) {
  const server = createServer(handler);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(
    () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(resolve);
      }),
  );
  return "http://127.0.0.1:" + server.address().port;
}

test("Axios HTTP adapter sends JSON, JWTs and multipart boundaries over the wire", async (t) => {
  const received = [];
  const baseUrl = await localServer(t, async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    received.push({
      headers: request.headers,
      body: Buffer.concat(chunks).toString(),
    });
    send(response, []);
  });
  const client = createApiClient({
    baseUrl,
    getAccessToken: () => "test-only-token",
  });
  await client.post(
    mergePath,
    { requestId: "test-snapshot", items: [] },
    { auth: true },
  );
  assert.equal(received[0].headers.authorization, "Bearer test-only-token");
  assert.equal(received[0].headers["content-type"], "application/json");
  assert.deepEqual(JSON.parse(received[0].body), {
    requestId: "test-snapshot",
    items: [],
  });
  const form = new FormData();
  form.append("Name", "Test logo");
  form.append(
    "Logo",
    new Blob(["test-only-file"], { type: "image/png" }),
    "test.png",
  );
  await client.post("api/admin/Brands/Create", form, { auth: true });
  assert.match(
    received[1].headers["content-type"],
    /^multipart\/form-data; boundary=/,
  );
  const boundary = received[1].headers["content-type"].split("boundary=")[1];
  assert.ok(received[1].body.includes("--" + boundary));
  assert.match(received[1].body, /name="Name"/);
  assert.match(received[1].body, /filename="test.png"/);
  assert.equal(received.length, 2);
});

test("Axios deadlines cover incomplete HTTP response bodies without retrying merges", async (t) => {
  let calls = 0;
  const baseUrl = await localServer(t, (_request, response) => {
    calls++;
    response.writeHead(200, { "Content-Type": "application/json" });
    response.write('{"success":true,"data":');
    // Deliberately leave the body incomplete until cancellation closes the socket.
  });
  const client = createApiClient({ baseUrl, timeoutMs: 80 });
  await assert.rejects(client.post(mergePath, {}), {
    kind: "timeout",
    outcomeUnknown: true,
  });
  assert.equal(calls, 1);
});

test("Axios HTTP adapter does not follow redirects or replay mutations", async (t) => {
  let calls = 0;
  const baseUrl = await localServer(t, (_request, response) => {
    calls++;
    response.writeHead(307, { Location: "/api/customer/Cart/Get" });
    response.end("Redirect");
  });
  const client = createApiClient({ baseUrl });
  await assert.rejects(client.post(mergePath, {}), {
    kind: "http",
    status: 307,
    outcomeUnknown: true,
  });
  assert.equal(calls, 1);
});

test("zero disables the deadline and Axios returns complete accepted responses", async (t) => {
  const baseUrl = await localServer(t, (_request, response) => {
    const timer = setTimeout(
      () => send(response, { pendingConfirmation: true }, 202),
      25,
    );
    response.on("close", () => clearTimeout(timer));
  });
  const client = createApiClient({ baseUrl, timeoutMs: 0 });
  const result = await client.patch("api/superadmin/Account/Profile", {});
  assert.equal(result.status, 202);
  assert.deepEqual(result.data, { pendingConfirmation: true });
});

test("Axios browser XHR adapter supports JWTs, multipart and timeout normalization", async (t) => {
  const baseUrl = await localServer(t, async (request, response) => {
    if (request.url.includes("Products/GetAll")) return;
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    send(response, {
      authorization: request.headers.authorization ?? null,
      contentType: request.headers["content-type"] ?? null,
      body: Buffer.concat(chunks).toString(),
    });
  });
  // Isolate module loading so Axios detects XMLHttpRequest at import time.
  // This is a jsdom transport test, not browser automation or visual verification.
  const script = `
    import assert from 'node:assert/strict';
    import { JSDOM } from 'jsdom';
    const baseUrl = ${JSON.stringify(baseUrl)};
    const dom = new JSDOM('', { url: baseUrl });
    globalThis.window = dom.window;
    globalThis.document = dom.window.document;
    globalThis.XMLHttpRequest = dom.window.XMLHttpRequest;
    globalThis.FormData = dom.window.FormData;
    const { createApiClient } = await import('./src/api/apiClient.js');
    try {
      const client = createApiClient({ baseUrl, getAccessToken: () => 'xhr-test-token' });
      const { data } = await client.get('api/customer/Cart/Get', { auth: true });
      assert.equal(data.authorization, 'Bearer xhr-test-token');
      const form = new FormData();
      form.append('Name', 'XHR test');
      const upload = await client.post('api/admin/Brands/Create', form);
      assert.ok(upload.data.contentType.startsWith('multipart/form-data; boundary='));
      assert.ok(upload.data.body.includes('XHR test'));
      assert.equal(upload.data.authorization, null);
      await assert.rejects(client.get('api/customer/Products/GetAll', { timeoutMs: 80 }), {
        kind: 'timeout', outcomeUnknown: false,
      });
      console.log('PASS: Axios XHR transport');
    } finally { dom.window.close(); }
  `;
  const { stdout } = await execute(
    process.execPath,
    ["--input-type=module", "-e", script],
    {
      cwd: process.cwd(),
      timeout: 15000,
    },
  );
  assert.match(stdout, /PASS: Axios XHR transport/);
});
