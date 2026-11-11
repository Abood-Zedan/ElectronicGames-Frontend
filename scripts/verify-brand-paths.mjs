import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "vite";
import { brandLogos } from "../src/mocks/brandLogos.js";

const server = await createServer({
  server: { host: "127.0.0.1", port: 0 },
});
try {
  await server.listen();
  const { port } = server.httpServer.address();
  for (const [brand, path] of Object.entries(brandLogos)) {
    const response = await fetch(`http://127.0.0.1:${port}${path}`);
    assert.equal(response.status, 200, brand);
    assert.match(response.headers.get("content-type"), /^image\//, brand);
    const bytes = Buffer.from(await response.arrayBuffer());
    const original = await readFile(new URL("../public" + path, import.meta.url));
    assert.deepEqual(bytes, original, brand);
    const built = await readFile(new URL("../dist" + path, import.meta.url));
    assert.deepEqual(built, original, brand);
    console.log(`PASS: ${brand}: HTTP 200, image content type, unchanged build asset`);
  }
} finally {
  await server.close();
}
