import { Readable } from "node:stream";
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { onRequest } from "firebase-functions/v2/https";
import { application } from "./routes.mjs";
import { createFirestoreAdapter } from "./firestore-adapter.mjs";

initializeApp({ credential: applicationDefault() });

const firestore = getFirestore();
const bucket = getStorage().bucket();

const storage = {
  async upload(path, bytes, { contentType }) {
    await bucket.file(path).save(Buffer.from(bytes), {
      resumable: false,
      metadata: { contentType, cacheControl: "private, max-age=0, no-transform" },
    });
    return { ok: true };
  },
  async download(path) {
    const file = bucket.file(path);
    const [metadata] = await file.getMetadata();
    const stream = file.createReadStream();
    return new Response(Readable.toWeb(stream), {
      headers: {
        "content-type": metadata.contentType || "application/octet-stream",
        "content-length": String(metadata.size || 0),
      },
    });
  },
  async remove(paths) {
    await Promise.all(paths.map((path) => bucket.file(path).delete({ ignoreNotFound: true })));
    return { ok: true };
  },
};

const handle = application({
  db: createFirestoreAdapter(firestore),
  storage,
  BackendError: class BackendError extends Error {
    constructor(code, status = 400) { super(code); this.code = code; this.status = status; }
  },
});

export const api = onRequest({ region: "europe-west1", maxInstances: 10 }, async (incoming, outgoing) => {
  try {
    const headers = new Headers();
    for (const [key, raw] of Object.entries(incoming.headers)) {
      if (raw !== undefined) headers.set(key, Array.isArray(raw) ? raw.join(", ") : String(raw));
    }
    const origin = `${incoming.protocol}://${incoming.get("host")}`;
    const request = new Request(new URL(incoming.originalUrl, origin), {
      method: incoming.method,
      headers,
      ...(incoming.method === "GET" || incoming.method === "HEAD" ? {} : { body: incoming.rawBody }),
    });
    const response = await handle({ request, requestId: incoming.get("x-cloud-trace-context") || crypto.randomUUID() });
    response.headers.forEach((value, key) => outgoing.setHeader(key, value));
    outgoing.status(response.status).send(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error("Misk API request failed", error);
    outgoing.status(500).json({ error: "database_unavailable" });
  }
});
