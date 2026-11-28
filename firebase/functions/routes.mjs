// مسك — واجهة الخادم. لا تُستهلك الهويات أو المسارات من مدخلات المتصفح.
const SETTINGS_ID = 1;
const SESSION_DAYS = 7;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const PBKDF2_ITERATIONS = 120000;
const IMAGE_PATH = /^products\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const STATUSES = ["new", "confirmed", "shipped", "delivered", "cancelled"];

const DEFAULT_SETTINGS = {
  name: "مسك",
  tagline: "قطع مختارة بعناية وتوصيل لكل محافظات مصر",
  deliveryFee: 50,
  whatsapp: "",
  isOpen: true,
};

export function application({ db, storage, BackendError }) {
  const fail = (code, status = 400) => {
    throw new BackendError(code, status);
  };
  const now = () => new Date().toISOString();
  const json = (data, status = 200) =>
    Response.json(data, { status, headers: { "cache-control": "no-store" } });

  const rowsOf = (result, status = 503) => {
    if (!result || result.error) fail("database_unavailable", status);
    return Array.isArray(result.data) ? result.data : [];
  };
  const single = (result) => rowsOf(result)[0] ?? null;

  function asString(value, min, max, code = "invalid_input") {
    if (typeof value !== "string") fail(code, 400);
    const text = value.trim();
    if (text.length < min || text.length > max) fail(code, 400);
    return text;
  }
  function asInt(value, min, max, code = "invalid_input") {
    if (!Number.isInteger(value) || value < min || value > max) fail(code, 400);
    return value;
  }
  function asBool(value, code = "invalid_input") {
    if (typeof value !== "boolean") fail(code, 400);
    return value;
  }

  async function readJson(request, maxBytes = 262144) {
    if (!request.headers.get("content-type")?.startsWith("application/json")) {
      fail("invalid_input", 400);
    }
    const reader = request.body?.getReader();
    if (!reader) fail("invalid_input", 400);
    let size = 0;
    const chunks = [];
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxBytes) fail("payload_too_large", 413);
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    try {
      const parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) fail("invalid_input", 400);
      return parsed;
    } catch (error) {
      if (error instanceof BackendError) throw error;
      fail("invalid_input", 400);
    }
  }

  function b64(bytes) {
    let text = "";
    for (const byte of bytes) text += String.fromCharCode(byte);
    return btoa(text);
  }
  function randomToken(bytes = 32) {
    return b64(crypto.getRandomValues(new Uint8Array(bytes)))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  }
  async function sha256Hex(text) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  async function derive(password, saltB64, iterations) {
    const salt = Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
      key,
      256,
    );
    return b64(new Uint8Array(bits));
  }
  async function hashPassword(password) {
    const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
    const hash = await derive(password, salt, PBKDF2_ITERATIONS);
    return `pbkdf2$${PBKDF2_ITERATIONS}$${salt}$${hash}`;
  }
  function sameText(a, b) {
    if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }
  async function verifyPassword(password, stored) {
    const parts = typeof stored === "string" ? stored.split("$") : [];
    if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
    const iterations = Number(parts[1]);
    if (!Number.isInteger(iterations) || iterations < 10000) return false;
    const hash = await derive(password, parts[2], iterations);
    return sameText(hash, parts[3]);
  }

  async function createSession() {
    const token = randomToken(32);
    const result = await db.from("admin_sessions").insert({
      id: crypto.randomUUID(),
      token_hash: await sha256Hex(token),
      created_at: now(),
      expires_at: new Date(Date.now() + SESSION_DAYS * 86400000).toISOString(),
    });
    if (result?.error) fail("database_unavailable", 503);
    return token;
  }

  async function requireAdmin(request) {
    const token = request.headers.get("x-admin-token");
    if (typeof token !== "string" || token.length < 20 || token.length > 200) {
      fail("unauthorized", 401);
    }
    const hash = await sha256Hex(token);
    const session = single(
      await db.from("admin_sessions").select("id,token_hash,expires_at").eq("token_hash", hash).limit(1),
    );
    if (!session) fail("unauthorized", 401);
    const expiry = Date.parse(session.expires_at);
    if (!Number.isFinite(expiry) || expiry < Date.now()) {
      await db.from("admin_sessions").delete().eq("id", session.id);
      fail("unauthorized", 401);
    }
    return { sessionHash: hash };
  }

  async function settingsRow() {
    return single(await db.from("store_settings").select("*").eq("id", SETTINGS_ID).limit(1));
  }
  const mapSettings = (row) =>
    row
      ? {
          name: row.store_name,
          tagline: row.tagline || "",
          deliveryFee: Number(row.delivery_fee) || 0,
          whatsapp: row.whatsapp || "",
          isOpen: Boolean(row.is_open),
        }
      : { ...DEFAULT_SETTINGS };
  const mapProduct = (row) => ({
    id: row.id,
    name: row.name,
    description: row.description || "",
    category: row.category || "",
    price: Number(row.price) || 0,
    costPrice: Number(row.cost_price) || 0,
    stockQuantity: row.stock_quantity == null ? null : Number(row.stock_quantity),
    imagePath: row.image_path || "",
    isActive: Boolean(row.is_active),
    sortOrder: Number(row.sort_order) || 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
  const mapOrder = (row) => ({
    id: row.id,
    orderNumber: Number(row.order_number),
    customerName: row.customer_name,
    phone: row.phone,
    address: row.address,
    notes: row.notes || "",
    items: Array.isArray(row.items) ? row.items : [],
    subtotal: Number(row.subtotal) || 0,
    deliveryFee: Number(row.delivery_fee) || 0,
    total: Number(row.total) || 0,
    status: row.status,
    createdAt: row.created_at,
  });

  function normalizePhone(value) {
    const raw = typeof value === "string" ? value : "";
    let digits = raw.replace(/[^\d]/g, "");
    if (digits.startsWith("0020")) digits = digits.slice(4);
    else if (digits.startsWith("20") && digits.length === 12) digits = `0${digits.slice(2)}`;
    else if (digits.length === 10 && digits.startsWith("1")) digits = `0${digits}`;
    if (!/^01[0125][0-9]{8}$/.test(digits)) fail("invalid_phone", 400);
    return digits;
  }

  async function nextOrderNumber() {
    const row = single(
      await db.from("store_orders").select("order_number").order("order_number", { ascending: false }).limit(1),
    );
    return row ? Number(row.order_number) + 1 : 1001;
  }

  async function adjustStock(id, delta) {
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const product = single(await db.from("store_products").select("id,stock_quantity").eq("id", id).limit(1));
      if (!product) return true;
      if (product.stock_quantity == null) return true;
      const current = Number(product.stock_quantity);
      const next = current + delta;
      if (next < 0) return false;
      const result = await db.from("store_products").update({ stock_quantity: next, updated_at: now() })
        .eq("id", id).eq("stock_quantity", current).select("id");
      if (result?.error) fail("database_unavailable", 503);
      if (Array.isArray(result?.data) && result.data.length) return true;
    }
    return false;
  }

  function productPatch(body) {
    return {
      name: asString(body.name, 2, 80),
      description: typeof body.description === "string" ? body.description.trim().slice(0, 600) : "",
      category: asString(body.category, 2, 40),
      price: asInt(body.price, 1, 1000000),
      cost_price: asInt(body.costPrice, 0, 1000000),
      stock_quantity: body.stockQuantity === null ? null : asInt(body.stockQuantity, 0, 1000000),
      image_path: typeof body.imagePath === "string" && body.imagePath ? body.imagePath : "",
      is_active: asBool(body.isActive),
    };
  }

  async function serveImage(pathname, request) {
    const match = pathname.match(/^\/images\/(products\/[0-9a-f-]{36}\.jpg)$/);
    if (!match || !IMAGE_PATH.test(match[1])) fail("not_found", 404);
    if (request.method !== "GET" && request.method !== "HEAD") fail("not_found", 404);
    let file;
    try {
      file = await storage.download(match[1]);
    } catch (error) {
      if (error?.code === "storage_object_not_found") fail("not_found", 404);
      fail("database_unavailable", 503);
    }
    if (!file?.body) fail("not_found", 404);
    const headers = {
      "content-type": "image/jpeg",
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    };
    if (request.method === "HEAD") {
      await file.body.cancel().catch(() => {});
      return new Response(null, { status: 200, headers });
    }
    return new Response(file.body, { status: 200, headers });
  }

  return async (ctx) => {
    const request = ctx.request;
    const pathname = new URL(request.url).pathname;
    let path = null;
    const match = pathname.match(
      /^\/(?:functions\/v1\/)?[A-Za-z0-9_-]+(\/api\/.*|\/admin\/.*|\/images\/.*)$/,
    );
    if (match) path = match[1];
    else if (/^\/(api|admin|images)\//.test(pathname)) path = pathname;
    if (!path) fail("not_found", 404);

    if (path === "/api/health" && request.method === "GET") {
      return json({ ok: true });
    }

    if (path.startsWith("/images/")) {
      return serveImage(path, request);
    }

    if (path === "/api/store" && request.method === "GET") {
      const settings = mapSettings(await settingsRow());
      const products = rowsOf(
        await db
          .from("store_products")
          .select("*")
          .eq("is_active", true)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: false })
          .limit(300),
      ).map(mapProduct);
      return json({ settings, products });
    }

    if (path === "/api/orders" && request.method === "POST") {
      const body = await readJson(request, 65536);
      const customerName = asString(body.customerName, 2, 60);
      const phone = normalizePhone(body.phone);
      const address = asString(body.address, 8, 300);
      const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 300) : "";

      if (!Array.isArray(body.items) || body.items.length === 0) fail("invalid_input", 400);
      if (body.items.length > 30) fail("too_many_items", 400);
      const wanted = new Map();
      for (const line of body.items) {
        if (!line || typeof line !== "object" || !UUID.test(line.id)) fail("invalid_input", 400);
        const qty = asInt(line.qty, 1, 50);
        const total = (wanted.get(line.id) || 0) + qty;
        if (total > 50) fail("invalid_input", 400);
        wanted.set(line.id, total);
      }

      const settings = mapSettings(await settingsRow());
      if (!settings.isOpen) fail("store_closed", 409);

      const catalog = rowsOf(
        await db.from("store_products").select("*").eq("is_active", true).limit(300),
      ).map(mapProduct);

      const items = [];
      let subtotal = 0;
      for (const [id, qty] of wanted) {
        const product = catalog.find((entry) => entry.id === id);
        if (!product) fail("product_unavailable", 409);
        subtotal += product.price * qty;
        if (product.stockQuantity !== null && qty > product.stockQuantity) fail("stock_unavailable", 409);
        items.push({ id, name: product.name, price: product.price, unitCost: product.costPrice, stockTracked: product.stockQuantity !== null, qty, imagePath: product.imagePath });
      }
      if (subtotal <= 0) fail("invalid_input", 400);

      const reserved = [];
      for (const item of items) {
        if (!item.stockTracked) continue;
        const ok = await adjustStock(item.id, -item.qty);
        if (!ok) {
          for (const held of reserved.reverse()) await adjustStock(held.id, held.qty);
          fail("stock_unavailable", 409);
        }
        reserved.push(item);
      }

      const deliveryFee = settings.deliveryFee;
      const total = subtotal + deliveryFee;
      const order = {
        id: crypto.randomUUID(),
        customer_name: customerName,
        phone,
        address,
        notes,
        items,
        subtotal,
        delivery_fee: deliveryFee,
        total,
        status: "new",
        created_at: now(),
        updated_at: now(),
      };

      let saved = false;
      let orderNumber = await nextOrderNumber();
      for (let attempt = 0; attempt < 6 && !saved; attempt += 1) {
        const result = await db.from("store_orders").insert({ ...order, order_number: orderNumber });
        if (!result?.error) {
          saved = true;
          break;
        }
        if (result.error.code !== "23505") {
          for (const held of reserved.reverse()) await adjustStock(held.id, held.qty);
          fail("database_unavailable", 503);
        }
        orderNumber = await nextOrderNumber();
      }
      if (!saved) {
        for (const held of reserved.reverse()) await adjustStock(held.id, held.qty);
        fail("database_unavailable", 503);
      }
      return json({ orderNumber, subtotal, deliveryFee, total }, 201);
    }

    if (path === "/admin/status" && request.method === "GET") {
      const admin = single(await db.from("admin_users").select("id").limit(1));
      const settings = mapSettings(await settingsRow());
      return json({ initialized: Boolean(admin), storeName: settings.name });
    }

    if (path === "/admin/setup" && request.method === "POST") {
      const body = await readJson(request, 16384);
      const username = asString(body.username, 3, 32);
      if (!/^[A-Za-z0-9_.-]+$/.test(username)) fail("invalid_input", 400);
      const password = asString(body.password, 8, 100);
      const existing = single(await db.from("admin_users").select("id").limit(1));
      if (existing) fail("already_initialized", 409);
      const result = await db.from("admin_users").insert({
        id: crypto.randomUUID(),
        username: username.toLowerCase(),
        password_hash: await hashPassword(password),
        created_at: now(),
      });
      if (result?.error) {
        if (result.error.code === "23505") fail("already_initialized", 409);
        fail("database_unavailable", 503);
      }
      if (!(await settingsRow())) {
        await db.from("store_settings").insert({
          id: SETTINGS_ID,
          store_name: DEFAULT_SETTINGS.name,
          tagline: DEFAULT_SETTINGS.tagline,
          delivery_fee: DEFAULT_SETTINGS.deliveryFee,
          whatsapp: DEFAULT_SETTINGS.whatsapp,
          is_open: DEFAULT_SETTINGS.isOpen,
          updated_at: now(),
        });
      }
      return json({ token: await createSession() }, 201);
    }

    if (path === "/admin/login" && request.method === "POST") {
      const body = await readJson(request, 16384);
      const username = asString(body.username, 1, 32);
      const password = typeof body.password === "string" ? body.password : "";
      if (password.length < 1 || password.length > 100) fail("invalid_credentials", 401);
      const admin = single(
        await db.from("admin_users").select("id,username,password_hash").eq("username", username.toLowerCase()).limit(1),
      );
      if (!admin || !(await verifyPassword(password, admin.password_hash))) {
        await new Promise((resolve) => setTimeout(resolve, 350));
        fail("invalid_credentials", 401);
      }
      return json({ token: await createSession() });
    }

    if (path === "/admin/logout" && request.method === "POST") {
      const auth = await requireAdmin(request);
      await db.from("admin_sessions").delete().eq("token_hash", auth.sessionHash);
      return json({ ok: true });
    }

    if (path === "/admin/session" && request.method === "GET") {
      await requireAdmin(request);
      return json({ ok: true });
    }

    if (path === "/admin/orders" && request.method === "GET") {
      await requireAdmin(request);
      const rows = rowsOf(
        await db.from("store_orders").select("*").order("created_at", { ascending: false }).limit(200),
      ).map(mapOrder);
      return json(rows);
    }

    if (path === "/admin/finance/expenses" && request.method === "GET") {
      await requireAdmin(request);
      const rows = rowsOf(
        await db.from("store_expenses").select("*").order("created_at", { ascending: false }).limit(1000),
      ).map((row) => ({
        id: row.id,
        description: row.description,
        amount: Number(row.amount) || 0,
        createdAt: row.created_at,
      }));
      return json(rows);
    }

    if (path === "/admin/finance/expenses" && request.method === "POST") {
      await requireAdmin(request);
      const body = await readJson(request, 8192);
      const row = {
        id: crypto.randomUUID(),
        description: asString(body.description, 2, 120),
        amount: asInt(body.amount, 1, 10000000),
        created_at: now(),
      };
      const result = await db.from("store_expenses").insert(row);
      if (result?.error) fail("database_unavailable", 503);
      return json({ id: row.id, description: row.description, amount: row.amount, createdAt: row.created_at }, 201);
    }

    const expenseMatch = path.match(/^\/admin\/finance\/expenses\/([0-9a-f-]{36})$/);
    if (expenseMatch && UUID.test(expenseMatch[1])) {
      await requireAdmin(request);
      if (request.method !== "DELETE") fail("not_found", 404);
      const existing = single(await db.from("store_expenses").select("id").eq("id", expenseMatch[1]).limit(1));
      if (!existing) fail("not_found", 404);
      const result = await db.from("store_expenses").delete().eq("id", expenseMatch[1]);
      if (result?.error) fail("database_unavailable", 503);
      return json({ ok: true });
    }

    const orderMatch = path.match(/^\/admin\/orders\/([0-9a-f-]{36})$/);
    if (orderMatch && UUID.test(orderMatch[1])) {
      await requireAdmin(request);
      if (request.method !== "PATCH") fail("not_found", 404);
      const body = await readJson(request, 8192);
      if (typeof body.status !== "string" || !STATUSES.includes(body.status)) fail("invalid_status", 400);
      const existing = single(await db.from("store_orders").select("id,status,items").eq("id", orderMatch[1]).limit(1));
      if (!existing) fail("not_found", 404);
      if (existing.status === body.status) return json({ ok: true, status: body.status });
      const result = await db
        .from("store_orders")
        .update({ status: body.status, updated_at: now() })
        .eq("id", orderMatch[1]).eq("status", existing.status).select("id");
      if (result?.error) fail("database_unavailable", 503);
      if (!Array.isArray(result?.data) || !result.data.length) fail("write_conflict", 409);
      const stockDelta = existing.status === "cancelled" && body.status !== "cancelled" ? -1
        : existing.status !== "cancelled" && body.status === "cancelled" ? 1 : 0;
      if (stockDelta) {
        const adjusted = [];
        for (const item of Array.isArray(existing.items) ? existing.items : []) {
          if (!item.stockTracked) continue;
          const ok = await adjustStock(item.id, stockDelta * item.qty);
          if (!ok) {
            for (const held of adjusted.reverse()) await adjustStock(held.id, -stockDelta * held.qty);
            await db.from("store_orders").update({ status: existing.status, updated_at: now() }).eq("id", orderMatch[1]).eq("status", body.status);
            fail("stock_unavailable", 409);
          }
          adjusted.push(item);
        }
      }
      return json({ ok: true, status: body.status });
    }

    if (path === "/admin/products" && request.method === "GET") {
      await requireAdmin(request);
      const rows = rowsOf(
        await db
          .from("store_products")
          .select("*")
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: false })
          .limit(300),
      ).map(mapProduct);
      return json(rows);
    }

    if (path === "/admin/products" && request.method === "POST") {
      await requireAdmin(request);
      const body = await readJson(request, 65536);
      const patch = productPatch(body);
      if (patch.image_path && !IMAGE_PATH.test(patch.image_path)) fail("invalid_input", 400);
      const id = crypto.randomUUID();
      const stamp = now();
      const result = await db.from("store_products").insert({
        id,
        ...patch,
        sort_order: 0,
        created_at: stamp,
        updated_at: stamp,
      });
      if (result?.error) fail("database_unavailable", 503);
      const row = single(await db.from("store_products").select("*").eq("id", id).limit(1));
      if (!row) fail("database_unavailable", 503);
      return json(mapProduct(row), 201);
    }

    const productMatch = path.match(/^\/admin\/products\/([0-9a-f-]{36})$/);
    if (productMatch && UUID.test(productMatch[1])) {
      await requireAdmin(request);
      const id = productMatch[1];
      if (request.method === "GET") {
        const row = single(await db.from("store_products").select("*").eq("id", id).limit(1));
        if (!row) fail("not_found", 404);
        return json(mapProduct(row));
      }
      if (request.method === "PATCH") {
        const body = await readJson(request, 65536);
        const patch = productPatch(body);
        if (patch.image_path && !IMAGE_PATH.test(patch.image_path)) fail("invalid_input", 400);
        const existing = single(
          await db.from("store_products").select("id,image_path").eq("id", id).limit(1),
        );
        if (!existing) fail("not_found", 404);
        const result = await db
          .from("store_products")
          .update({ ...patch, updated_at: now() })
          .eq("id", id);
        if (result?.error) fail("database_unavailable", 503);
        if (existing.image_path && existing.image_path !== patch.image_path) {
          await storage.remove([existing.image_path]).catch(() => {});
        }
        const row = single(await db.from("store_products").select("*").eq("id", id).limit(1));
        if (!row) fail("database_unavailable", 503);
        return json(mapProduct(row));
      }
      if (request.method === "DELETE") {
        const existing = single(
          await db.from("store_products").select("id,image_path").eq("id", id).limit(1),
        );
        if (!existing) fail("not_found", 404);
        const result = await db.from("store_products").delete().eq("id", id);
        if (result?.error) fail("database_unavailable", 503);
        if (existing.image_path) await storage.remove([existing.image_path]).catch(() => {});
        return json({ ok: true });
      }
      fail("not_found", 404);
    }

    if (path === "/admin/settings" && request.method === "GET") {
      await requireAdmin(request);
      return json(mapSettings(await settingsRow()));
    }

    if (path === "/admin/settings" && request.method === "PUT") {
      await requireAdmin(request);
      const body = await readJson(request, 16384);
      const values = {
        store_name: asString(body.name, 1, 40),
        tagline: typeof body.tagline === "string" ? body.tagline.trim().slice(0, 140) : "",
        delivery_fee: asInt(body.deliveryFee, 0, 500),
        whatsapp: typeof body.whatsapp === "string" ? body.whatsapp.replace(/[^\d]/g, "").slice(0, 15) : "",
        is_open: asBool(body.isOpen),
        updated_at: now(),
      };
      const existing = await settingsRow();
      if (existing) {
        const result = await db.from("store_settings").update(values).eq("id", SETTINGS_ID);
        if (result?.error) fail("database_unavailable", 503);
      } else {
        const result = await db
          .from("store_settings")
          .insert({ id: SETTINGS_ID, ...values });
        if (result?.error) fail("database_unavailable", 503);
      }
      return json(mapSettings(await settingsRow()));
    }

    if (path === "/admin/password" && request.method === "POST") {
      await requireAdmin(request);
      const body = await readJson(request, 16384);
      const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
      const newPassword = asString(body.newPassword, 8, 100);
      const admin = single(await db.from("admin_users").select("id,password_hash").limit(1));
      if (!admin || !(await verifyPassword(currentPassword, admin.password_hash))) {
        await new Promise((resolve) => setTimeout(resolve, 350));
        fail("invalid_credentials", 401);
      }
      const result = await db
        .from("admin_users")
        .update({ password_hash: await hashPassword(newPassword) })
        .eq("id", admin.id);
      if (result?.error) fail("database_unavailable", 503);
      return json({ ok: true });
    }

    if (path === "/admin/uploads" && request.method === "POST") {
      await requireAdmin(request);
      if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "image/jpeg") fail("invalid_upload", 422);
      const reader = request.body?.getReader();
      if (!reader) fail("invalid_upload", 422);
      const chunks = [];
      let size = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > MAX_IMAGE_BYTES) fail("invalid_size", 413);
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
      if (size < 4) fail("invalid_upload", 422);
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
      if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff || bytes[size - 2] !== 0xff || bytes[size - 1] !== 0xd9) fail("invalid_upload", 422);
      const objectPath = `products/${crypto.randomUUID()}.jpg`;
      await storage.upload(objectPath, bytes, { contentType: "image/jpeg" });
      return json({ imagePath: objectPath });
    }

    fail("not_found", 404);
  };
}
