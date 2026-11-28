import type {
  AdminOrder,
  CheckoutInput,
  CreatedOrder,
  CustomerProfile,
  Expense,
  OrderStatus,
  Product,
  ProductInput,
  StoreData,
  StoreSettings,
} from "./types";
import { firebaseClient } from "./firebase";
import { ApiError } from "./api-error";

const TOKEN_KEY = "misk-admin-token";
const SETTINGS_ID = "1";
const ORDER_STATUSES = new Set<OrderStatus>(["new", "confirmed", "shipped", "delivered", "cancelled"]);
const DEFAULT_SETTINGS: StoreSettings = {
  name: "مسك",
  tagline: "قطع مختارة بعناية وتوصيل لكل محافظات مصر",
  deliveryFee: 50,
  whatsapp: "",
  isOpen: true,
};

export function getToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch { /* Firebase Auth keeps its own persistent session. */ }
}

export function imageUrl(imagePath: string): string {
  return imagePath?.startsWith("data:image/jpeg;base64,") ? imagePath : "";
}

function fail(code: string, status = 400): never { throw new ApiError(code, status); }
function stamp() { return new Date().toISOString(); }
function uuid() { return crypto.randomUUID(); }
function fromProduct(row: any): Product {
  return {
    id: row.id,
    name: row.name || "",
    description: row.description || "",
    category: row.category || "",
    price: Number(row.price) || 0,
    costPrice: Number(row.cost_price) || 0,
    stockQuantity: row.stock_quantity == null ? null : Number(row.stock_quantity),
    imagePath: row.image_path || "",
    isActive: Boolean(row.is_active),
    sortOrder: Number(row.sort_order) || 0,
    createdAt: row.created_at || stamp(),
    updatedAt: row.updated_at || stamp(),
  };
}
function toProductRow(id: string, input: ProductInput, previous?: any) {
  const time = stamp();
  return {
    id,
    name: input.name.trim(),
    description: input.description.trim(),
    category: input.category.trim(),
    price: Number(input.price),
    cost_price: Number(input.costPrice),
    stock_quantity: input.stockQuantity == null ? null : Number(input.stockQuantity),
    image_path: input.imagePath || "",
    is_active: Boolean(input.isActive),
    sort_order: Number(previous?.sort_order) || 0,
    created_at: previous?.created_at || time,
    updated_at: time,
  };
}
function fromSettings(row: any): StoreSettings {
  return row ? {
    name: row.store_name || DEFAULT_SETTINGS.name,
    tagline: row.tagline || "",
    deliveryFee: Number(row.delivery_fee) || 0,
    whatsapp: row.whatsapp || "",
    isOpen: Boolean(row.is_open),
  } : { ...DEFAULT_SETTINGS };
}
function fromExpense(row: any): Expense {
  return { id: row.id, description: row.description || "", amount: Number(row.amount) || 0, createdAt: row.created_at || stamp() };
}
function orderNumber() {
  return Number(`${Date.now().toString().slice(-7)}${Math.floor(10 + Math.random() * 90)}`);
}
function normalizePhone(value: string) {
  let digits = value.replace(/[^\d]/g, "");
  if (digits.startsWith("0020")) digits = digits.slice(4);
  else if (digits.startsWith("20") && digits.length === 12) digits = `0${digits.slice(2)}`;
  else if (digits.length === 10 && digits.startsWith("1")) digits = `0${digits}`;
  if (!/^01[0125]\d{8}$/.test(digits)) fail("invalid_phone");
  return digits;
}
function validateText(value: string, min: number, max: number) {
  const text = value.trim();
  if (text.length < min || text.length > max) fail("invalid_input");
  return text;
}

function fromCustomer(uid: string, row: any, email = ""): CustomerProfile {
  return { uid, name: row.name || "", email: row.email || email, phone: row.phone || "", address: row.address || "", createdAt: row.created_at || stamp(), updatedAt: row.updated_at || stamp() };
}

async function authorizedAdmin() {
  const fb = await firebaseClient();
  await fb.auth.authStateReady?.();
  const user = fb.auth.currentUser;
  if (!user) fail("unauthorized", 401);
  const ref = fb.doc(fb.db, "admin_users", user.uid);
  const snapshot = await fb.getDoc(ref);
  if (!snapshot.exists()) fail("admin_not_configured", 403);
  return { fb, user };
}

async function readSettings(fb: any) {
  const snapshot = await fb.getDoc(fb.doc(fb.db, "store_settings", SETTINGS_ID));
  return snapshot.exists() ? snapshot.data() : null;
}

async function resolveOrder(row: any, productsById: Map<string, Product>, settings: StoreSettings): Promise<AdminOrder> {
  let items: AdminOrder["items"];
  if (Array.isArray(row.items)) {
    items = row.items;
  } else {
    items = (Array.isArray(row.product_requests) ? row.product_requests : []).map((line: any) => {
      const product = productsById.get(line.id);
      return product ? {
        id: product.id,
        name: product.name,
        price: product.price,
        qty: Number(line.qty) || 0,
        imagePath: product.imagePath,
        unitCost: product.costPrice,
        stockTracked: product.stockQuantity !== null,
      } : {
        id: String(line.id || ""), name: "منتج محذوف", price: 0,
        qty: Number(line.qty) || 0, imagePath: "", unitCost: 0, stockTracked: false,
      };
    });
  }
  const subtotal = Number(row.subtotal) || items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const deliveryFee = row.delivery_fee == null ? settings.deliveryFee : Number(row.delivery_fee) || 0;
  return {
    id: row.id,
    orderNumber: Number(row.order_number) || 0,
    customerName: row.customer_name || "",
    phone: row.phone || "",
    address: row.address || "",
    notes: row.notes || "",
    items,
    subtotal,
    deliveryFee,
    total: Number(row.total) || subtotal + deliveryFee,
    status: row.status || "new",
    createdAt: row.created_at || stamp(),
  };
}

export const api = {
  getStore: async (_signal?: AbortSignal): Promise<StoreData> => {
    const fb = await firebaseClient();
    const [settingsRow, productSnapshot] = await Promise.all([
      readSettings(fb),
      fb.getDocs(fb.query(fb.collection(fb.db, "store_products"), fb.where("is_active", "==", true), fb.limit(300))),
    ]);
    const products: Product[] = productSnapshot.docs.map((item: any) => fromProduct({ id: item.id, ...item.data() }));
    products.sort((a, b) => a.sortOrder - b.sortOrder || b.createdAt.localeCompare(a.createdAt));
    return { settings: fromSettings(settingsRow), products };
  },

  createOrder: async (input: CheckoutInput): Promise<CreatedOrder> => {
    const fb = await firebaseClient();
    await fb.auth.authStateReady?.();
    const user = fb.auth.currentUser;
    const settingsRef = fb.doc(fb.db, "store_settings", SETTINGS_ID);
    const wanted = new Map<string, number>();
    if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 30) fail("too_many_items");
    for (const line of input.items) {
      if (!line || !/^[0-9a-f-]{36}$/i.test(line.id) || !Number.isInteger(line.qty) || line.qty < 1 || line.qty > 50) fail("invalid_input");
      const qty = (wanted.get(line.id) || 0) + line.qty;
      if (qty > 50) fail("invalid_input");
      wanted.set(line.id, qty);
    }
    const productRefs = [...wanted.keys()].map((id) => fb.doc(fb.db, "store_products", id));
    let subtotal = 0;
    let fee = 0;
    const id = uuid();
    const number = orderNumber();
    const customer = {
      customer_name: validateText(input.customerName, 2, 60),
      phone: normalizePhone(input.phone),
      address: validateText(input.address, 8, 300),
      notes: typeof input.notes === "string" ? input.notes.trim().slice(0, 300) : "",
    };

    await fb.runTransaction(fb.db, async (transaction: any) => {
      const settingsSnapshot = await transaction.get(settingsRef);
      const productSnapshots = await Promise.all(productRefs.map((ref) => transaction.get(ref)));
      const settings = fromSettings(settingsSnapshot.exists() ? settingsSnapshot.data() : null);
      if (!settings.isOpen) fail("store_closed", 409);
      fee = settings.deliveryFee;
      for (let index = 0; index < productSnapshots.length; index += 1) {
        const snapshot = productSnapshots[index];
        const product = snapshot.exists() ? fromProduct({ id: snapshot.id, ...snapshot.data() }) : null;
        const qty = wanted.get(productRefs[index].id) || 0;
        if (!product?.isActive) fail("product_unavailable", 409);
        if (product.stockQuantity !== null && qty > product.stockQuantity) fail("stock_unavailable", 409);
        subtotal += product.price * qty;
      }
      if (subtotal <= 0) fail("invalid_input");
      transaction.set(fb.doc(fb.db, "store_orders", id), {
        id,
        ...customer,
        ...(user ? { customer_uid: user.uid } : {}),
        product_requests: [...wanted].map(([productId, qty]) => ({ id: productId, qty })),
        order_number: number,
        status: "new",
        stock_reserved: false,
        created_at: stamp(),
        updated_at: stamp(),
      });
    });
    return { orderNumber: number, subtotal, deliveryFee: fee, total: subtotal + fee };
  },

  customerSession: async (): Promise<CustomerProfile | null> => {
    const fb = await firebaseClient();
    await fb.auth.authStateReady?.();
    const user = fb.auth.currentUser;
    if (!user) return null;
    const snapshot = await fb.getDoc(fb.doc(fb.db, "customers", user.uid));
    return snapshot.exists() ? fromCustomer(user.uid, snapshot.data(), user.email || "") : fromCustomer(user.uid, { name: user.displayName, email: user.email });
  },

  registerCustomer: async (input: { name: string; email: string; password: string; phone: string; address: string }): Promise<CustomerProfile> => {
    const fb = await firebaseClient();
    const name = validateText(input.name, 2, 60);
    const email = input.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("auth/invalid-email");
    if (input.password.length < 8 || input.password.length > 128) fail("auth/weak-password");
    const phone = normalizePhone(input.phone);
    const address = validateText(input.address, 8, 300);
    const credential = await fb.createUserWithEmailAndPassword(fb.auth, email, input.password);
    try {
      await fb.updateProfile(credential.user, { displayName: name });
      const time = stamp();
      const row = { uid: credential.user.uid, name, email, phone, address, created_at: time, updated_at: time };
      await fb.setDoc(fb.doc(fb.db, "customers", credential.user.uid), row);
      return fromCustomer(credential.user.uid, row);
    } catch (error) {
      await fb.deleteUser(credential.user).catch(() => undefined);
      throw error;
    }
  },

  loginCustomer: async (email: string, password: string): Promise<CustomerProfile> => {
    const fb = await firebaseClient();
    const credential = await fb.signInWithEmailAndPassword(fb.auth, email.trim().toLowerCase(), password);
    const snapshot = await fb.getDoc(fb.doc(fb.db, "customers", credential.user.uid));
    if (!snapshot.exists()) {
      await fb.signOut(fb.auth);
      fail("customer_profile_missing", 403);
    }
    return fromCustomer(credential.user.uid, snapshot.data(), credential.user.email || "");
  },

  updateCustomer: async (input: { name: string; phone: string; address: string }): Promise<CustomerProfile> => {
    const fb = await firebaseClient();
    await fb.auth.authStateReady?.();
    const user = fb.auth.currentUser;
    if (!user) fail("unauthorized", 401);
    const ref = fb.doc(fb.db, "customers", user.uid);
    const snapshot = await fb.getDoc(ref);
    if (!snapshot.exists()) fail("customer_profile_missing", 403);
    const row = { name: validateText(input.name, 2, 60), phone: normalizePhone(input.phone), address: validateText(input.address, 8, 300), updated_at: stamp() };
    await fb.updateDoc(ref, row);
    return fromCustomer(user.uid, { ...snapshot.data(), ...row }, user.email || "");
  },

  customerOrders: async () => {
    const fb = await firebaseClient();
    await fb.auth.authStateReady?.();
    const user = fb.auth.currentUser;
    if (!user) fail("unauthorized", 401);
    const snapshot = await fb.getDocs(fb.query(fb.collection(fb.db, "store_orders"), fb.where("customer_uid", "==", user.uid), fb.limit(50)));
    return snapshot.docs.map((item: any) => ({ id: item.id, ...item.data() })).sort((a: any, b: any) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
  },

  adminStatus: async () => {
    const fb = await firebaseClient();
    const settings = fromSettings(await readSettings(fb));
    return { initialized: true, storeName: settings.name };
  },

  setup: async (_email: string, _password: string) => fail("admin_setup_console", 403),

  login: async (email: string, password: string) => {
    const fb = await firebaseClient();
    const credential = await fb.signInWithEmailAndPassword(fb.auth, email.trim(), password);
    try {
      await authorizedAdmin();
    } catch (error) {
      await fb.signOut(fb.auth);
      if (error instanceof ApiError && error.code === "admin_not_configured") throw error;
      throw error;
    }
    return { token: await credential.user.getIdToken() };
  },

  logout: async () => {
    const fb = await firebaseClient();
    await fb.signOut(fb.auth);
    return { ok: true };
  },

  session: async () => { await authorizedAdmin(); return { ok: true }; },

  listOrders: async () => {
    const { fb } = await authorizedAdmin();
    const [snapshot, productSnapshot, settingsRow] = await Promise.all([
      fb.getDocs(fb.query(fb.collection(fb.db, "store_orders"), fb.orderBy("created_at", "desc"), fb.limit(200))),
      fb.getDocs(fb.query(fb.collection(fb.db, "store_products"), fb.limit(300))),
      readSettings(fb),
    ]);
    const products = new Map<string, Product>(productSnapshot.docs.map((item: any) => {
      const product = fromProduct({ id: item.id, ...item.data() });
      return [product.id, product];
    }));
    const settings = fromSettings(settingsRow);
    return Promise.all(snapshot.docs.map((item: any) => resolveOrder({ id: item.id, ...item.data() }, products, settings)));
  },

  listExpenses: async () => {
    const { fb } = await authorizedAdmin();
    const snapshot = await fb.getDocs(fb.query(fb.collection(fb.db, "store_expenses"), fb.orderBy("created_at", "desc"), fb.limit(1000)));
    return snapshot.docs.map((item: any) => fromExpense({ id: item.id, ...item.data() }));
  },

  addExpense: async (input: { description: string; amount: number }) => {
    const { fb } = await authorizedAdmin();
    if (!Number.isInteger(input.amount) || input.amount < 1 || input.amount > 10000000) fail("invalid_input");
    const row = { id: uuid(), description: validateText(input.description, 2, 120), amount: input.amount, created_at: stamp() };
    await fb.setDoc(fb.doc(fb.db, "store_expenses", row.id), row);
    return fromExpense(row);
  },

  deleteExpense: async (id: string) => {
    const { fb } = await authorizedAdmin();
    await fb.deleteDoc(fb.doc(fb.db, "store_expenses", id));
    return { ok: true };
  },

  setOrderStatus: async (id: string, status: OrderStatus) => {
    if (!ORDER_STATUSES.has(status)) fail("invalid_status");
    const { fb } = await authorizedAdmin();
    const orderRef = fb.doc(fb.db, "store_orders", id);
    await fb.runTransaction(fb.db, async (transaction: any) => {
      const orderSnapshot = await transaction.get(orderRef);
      if (!orderSnapshot.exists()) fail("not_found", 404);
      const order = orderSnapshot.data();
      if (order.status === status) return;
      const requests = Array.isArray(order.product_requests) ? order.product_requests : [];
      const shouldRelease = (status === "cancelled" || status === "new") && Boolean(order.stock_reserved);
      const shouldReserve = status !== "cancelled" && status !== "new" && !order.stock_reserved;
      const refs = requests.map((line: any) => fb.doc(fb.db, "store_products", String(line.id)));
      const snapshots = refs.length ? await Promise.all(refs.map((ref: any) => transaction.get(ref))) : [];
      const settingsSnapshot = shouldReserve ? await transaction.get(fb.doc(fb.db, "store_settings", SETTINGS_ID)) : null;
      let subtotal = 0;
      const items: AdminOrder["items"] = [];
      const stockUpdates: Array<{ ref: any; quantity: number }> = [];

      if (shouldReserve || !Array.isArray(order.items)) {
        for (let index = 0; index < snapshots.length; index += 1) {
          const snapshot = snapshots[index];
          const request = requests[index];
          if (!snapshot.exists()) {
            if (shouldReserve) fail("product_unavailable", 409);
            continue;
          }
          const product = fromProduct({ id: snapshot.id, ...snapshot.data() });
          const qty = Number(request.qty) || 0;
          if (qty < 1 || qty > 50) fail("invalid_input");
          if (shouldReserve && !product.isActive) fail("product_unavailable", 409);
          if (shouldReserve && product.stockQuantity !== null && qty > product.stockQuantity) fail("stock_unavailable", 409);
          subtotal += product.price * qty;
          items.push({ id: product.id, name: product.name, price: product.price, qty, imagePath: product.imagePath, unitCost: product.costPrice, stockTracked: product.stockQuantity !== null });
          if ((shouldReserve || shouldRelease) && product.stockQuantity !== null) {
            stockUpdates.push({ ref: refs[index], quantity: shouldReserve ? -qty : qty });
          }
        }
      }

      // All transaction reads finish before writes, so status and stock move together.
      for (const update of stockUpdates) {
        const snapshot = snapshots[refs.indexOf(update.ref)];
        const product = fromProduct({ id: snapshot.id, ...snapshot.data() });
        transaction.update(update.ref, { stock_quantity: (product.stockQuantity ?? 0) + update.quantity, updated_at: stamp() });
      }
      const settings = settingsSnapshot?.exists() ? fromSettings(settingsSnapshot.data()) : DEFAULT_SETTINGS;
      const patch: Record<string, unknown> = { status, updated_at: stamp() };
      if (shouldReserve) {
        patch.items = items;
        patch.subtotal = subtotal;
        patch.delivery_fee = settings.deliveryFee;
        patch.total = subtotal + settings.deliveryFee;
        patch.stock_reserved = true;
      } else if (shouldRelease) {
        patch.stock_reserved = false;
      }
      transaction.update(orderRef, patch);
    });
    return { ok: true, status };
  },

  listProducts: async () => {
    const { fb } = await authorizedAdmin();
    const snapshot = await fb.getDocs(fb.query(fb.collection(fb.db, "store_products"), fb.limit(300)));
    return snapshot.docs.map((item: any) => fromProduct({ id: item.id, ...item.data() }))
      .sort((a: Product, b: Product) => a.sortOrder - b.sortOrder || b.createdAt.localeCompare(a.createdAt));
  },

  createProduct: async (input: ProductInput) => {
    const { fb } = await authorizedAdmin();
    const row = toProductRow(uuid(), input);
    await fb.setDoc(fb.doc(fb.db, "store_products", row.id), row);
    return fromProduct(row);
  },

  updateProduct: async (id: string, input: ProductInput) => {
    const { fb } = await authorizedAdmin();
    const ref = fb.doc(fb.db, "store_products", id);
    const existing = await fb.getDoc(ref);
    if (!existing.exists()) fail("not_found", 404);
    const row = toProductRow(id, input, existing.data());
    await fb.setDoc(ref, row);
    return fromProduct(row);
  },

  deleteProduct: async (id: string) => {
    const { fb } = await authorizedAdmin();
    await fb.deleteDoc(fb.doc(fb.db, "store_products", id));
    return { ok: true };
  },

  getSettings: async () => {
    const { fb } = await authorizedAdmin();
    return fromSettings(await readSettings(fb));
  },

  saveSettings: async (settings: StoreSettings) => {
    const { fb } = await authorizedAdmin();
    if (!Number.isInteger(settings.deliveryFee) || settings.deliveryFee < 0 || settings.deliveryFee > 500) fail("invalid_input");
    const row = {
      id: SETTINGS_ID,
      store_name: validateText(settings.name, 1, 40),
      tagline: settings.tagline.trim().slice(0, 140),
      delivery_fee: settings.deliveryFee,
      whatsapp: settings.whatsapp.replace(/[^\d]/g, "").slice(0, 15),
      is_open: Boolean(settings.isOpen),
      updated_at: stamp(),
    };
    await fb.setDoc(fb.doc(fb.db, "store_settings", SETTINGS_ID), row);
    return fromSettings(row);
  },

  changePassword: async (currentPassword: string, newPassword: string) => {
    const { fb, user } = await authorizedAdmin();
    if (!user.email) fail("invalid_credentials", 401);
    const credential = fb.EmailAuthProvider.credential(user.email, currentPassword);
    await fb.reauthenticateWithCredential(user, credential);
    await fb.updatePassword(user, newPassword);
    return { ok: true };
  },

  uploadProductImage: async (image: Blob) => {
    if (image.size > 360 * 1024) fail("invalid_upload");
    const imagePath = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new ApiError("upload_failed", 0));
      reader.onload = () => resolve(String(reader.result || ""));
      reader.readAsDataURL(image);
    });
    if (!imagePath.startsWith("data:image/jpeg;base64,")) fail("invalid_upload");
    await authorizedAdmin();
    return { imagePath };
  },
};
