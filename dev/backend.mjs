// خادم تطوير محلي فقط: يشغّل نفس routes.mjs مع قاعدة وذاكرة تخزين وهمية.
import { createServer } from "node:http";
import { application } from "../functions/routes.mjs";
import { createMemoryRuntime, MemoryBackendError } from "./memory-runtime.mjs";

const PORT = Number(process.env.PORT || 8000);
const runtime = createMemoryRuntime();
const handle = application({
  db: runtime.db,
  storage: runtime.storage,
  BackendError: MemoryBackendError,
});

const server = createServer(async (incoming, outgoing) => {
  try {
    const url = new URL(incoming.url, `http://${incoming.headers.host || "127.0.0.1"}`);
    const limit = 4 * 1024 * 1024;
    const chunks = [];
    let size = 0;
    for await (const chunk of incoming) {
      size += chunk.length;
      if (size > limit) {
        outgoing.writeHead(413, { "content-type": "application/json" });
        outgoing.end(JSON.stringify({ error: "payload_too_large" }));
        return;
      }
      chunks.push(chunk);
    }

    const headers = {};
    if (incoming.headers["content-type"]) headers["content-type"] = incoming.headers["content-type"];
    if (incoming.headers["x-admin-token"]) headers["x-admin-token"] = incoming.headers["x-admin-token"];

    const init = { method: incoming.method, headers };
    if (incoming.method !== "GET" && incoming.method !== "HEAD") init.body = Buffer.concat(chunks);
    const request = new Request(url, init);

    const response = isStorage
      ? await runtime.transfer(request)
      : await handle({ request, requestId: crypto.randomUUID() });

    const buffer = Buffer.from(await response.arrayBuffer());
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(buffer);
  } catch (error) {
    const known = error instanceof MemoryBackendError;
    outgoing.writeHead(known ? error.status : 500, {
      "content-type": "application/json",
      "cache-control": "no-store",
    });
    outgoing.end(JSON.stringify({ error: known ? error.code : "local_failure" }));
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`خادم مسك المحلي شغال على http://127.0.0.1:${PORT}`);
  console.log("البيانات في الذاكرة فقط وتُرجع فاضية عند إعادة التشغيل.");
});
