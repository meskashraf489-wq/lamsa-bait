// بيانات محلية فقط — لا تُنقل إلى Function المنشور.
export class MemoryBackendError extends Error {
  constructor(code, status) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export function createMemoryRuntime() {
  const tables = {
    store_settings: [],
    admin_users: [],
    admin_sessions: [],
    store_products: [],
    store_orders: [],
    store_expenses: [],
  };
  const uniqueColumns = {
    admin_users: ["username"],
    admin_sessions: ["token_hash"],
    store_orders: ["order_number"],
  };
  const objects = new Map();
  const signatures = new Map();

  function conflicts(table, row) {
    const columns = uniqueColumns[table] || [];
    if (columns.length === 0) return false;
    return tables[table].some((existing) => columns.every((key) => existing[key] === row[key]));
  }

  function project(row, columns) {
    if (!columns || columns === "*") return { ...row };
    return Object.fromEntries(columns.split(",").map((key) => [key.trim(), row[key.trim()]]));
  }

  const db = {
    from(table) {
      if (!(table in tables)) throw new MemoryBackendError("invalid_table", 400);
      const filters = [];
      const orders = [];
      let limit = 1000;
      let mode = "read";
      let values = null;
      let columns = "*";

      const query = {
        select(value) {
          columns = value || "*";
          return query;
        },
        eq(key, value) {
          filters.push([key, value]);
          return query;
        },
        order(key, options = {}) {
          orders.push([key, options.ascending !== false]);
          return query;
        },
        limit(value) {
          limit = value;
          return query;
        },
        insert(value) {
          mode = "insert";
          values = value;
          return query;
        },
        update(value) {
          mode = "update";
          values = value;
          return query;
        },
        delete() {
          mode = "delete";
          return query;
        },
        then(resolve, reject) {
          return Promise.resolve()
            .then(() => execute())
            .then(resolve, reject);
        },
      };

      function execute() {
        if (mode === "insert") {
          if (conflicts(table, values)) return { data: null, error: { code: "23505" } };
          const row = { ...values };
          tables[table].push(row);
          return { data: [row], error: null };
        }

        const matched = tables[table].filter((row) =>
          filters.every(([key, value]) => row[key] === value),
        );

        if (mode === "update") {
          matched.forEach((row) => Object.assign(row, values));
          return { data: matched.map((row) => ({ ...row })), error: null };
        }
        if (mode === "delete") {
          tables[table] = tables[table].filter((row) => !matched.includes(row));
          return { data: matched.map((row) => ({ ...row })), error: null };
        }

        let result = [...matched];
        for (const [key, ascending] of [...orders].reverse()) {
          result.sort((a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * (ascending ? 1 : -1));
        }
        return { data: result.slice(0, limit).map((row) => project(row, columns)), error: null };
      }

      return query;
    },
  };

  function sign(path, operation) {
    const token = crypto.randomUUID();
    signatures.set(token, { path, operation, expires: Date.now() + 10 * 60 * 1000 });
    return { signedUrl: `/storage/v1/${operation}?token=${token}` };
  }

  const storage = {
    async upload(path, bytes, { contentType }) {
      objects.set(path, { bytes: new Uint8Array(bytes), type: contentType });
      return { ok: true };
    },
    async createSignedUploadUrl(path) {
      return sign(path, "upload");
    },
    async createSignedUrl(path) {
      return sign(path, "download");
    },
    async download(path) {
      const object = objects.get(path);
      if (!object) throw new MemoryBackendError("storage_object_not_found", 404);
      return new Response(object.bytes, {
        headers: {
          "content-type": object.type,
          "content-length": String(object.bytes.length),
        },
      });
    },
    async remove(paths) {
      for (const path of paths) objects.delete(path);
      return { ok: true };
    },
  };

  function transfer(request) {
    const url = new URL(request.url);
    const token = url.searchParams.get("token");
    const signed = signatures.get(token);
    if (!signed || signed.expires < Date.now()) {
      return Response.json({ error: "signature_expired" }, { status: 403 });
    }
    if (signed.operation === "download" && request.method === "GET") {
      const object = objects.get(signed.path);
      if (!object) return Response.json({ error: "not_found" }, { status: 404 });
      return new Response(object.bytes, {
        headers: {
          "content-type": object.type,
          "content-length": String(object.bytes.length),
        },
      });
    }
    if (signed.operation !== "upload" || request.method !== "PUT") {
      return Response.json({ error: "method_not_allowed" }, { status: 405 });
    }
    if (objects.has(signed.path)) return Response.json({ error: "object_exists" }, { status: 409 });

    return (async () => {
      const bytes = new Uint8Array(await request.arrayBuffer());
      if (bytes.length > 3 * 1024 * 1024) {
        return Response.json({ error: "payload_too_large" }, { status: 413 });
      }
      objects.set(signed.path, {
        bytes,
        type: request.headers.get("content-type") || "application/octet-stream",
      });
      signatures.delete(token);
      return Response.json({ ok: true });
    })();
  }

  return { db, storage, transfer, tables, objects };
}
