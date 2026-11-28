import type {
  AdminOrder,
  CheckoutInput,
  CreatedOrder,
  Expense,
  OrderStatus,
  Product,
  ProductInput,
  StoreData,
  StoreSettings,
} from "./types";

const API = "/functions/v1/app";
const TOKEN_KEY = "misk-admin-token";

export class ApiError extends Error {
  code: string;
  status: number;

  constructor(code: string, status: number) {
    super(code);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable */
  }
}

export function imageUrl(imagePath: string): string {
  return `${API}/images/${imagePath}`;
}

type RequestOptions = {
  method?: string;
  body?: unknown;
  rawBody?: BodyInit;
  contentType?: string;
  admin?: boolean;
  signal?: AbortSignal;
};

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, rawBody, contentType, admin = false, signal } = options;
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  else if (rawBody !== undefined && contentType) headers["content-type"] = contentType;
  if (admin) {
    const token = getToken();
    if (token) headers["x-admin-token"] = token;
  }

  let response: Response;
  try {
    response = await fetch(API + path, {
      method,
      headers,
      body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError("network", 0);
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const payload = data as { error?: string } | null;
    const fallback =
      response.status === 401
        ? "unauthorized"
        : response.status === 413
          ? "payload_too_large"
          : response.status >= 500
            ? "database_unavailable"
            : "invalid_input";
    throw new ApiError(payload?.error || fallback, response.status);
  }

  return data as T;
}

export const api = {
  getStore: (signal?: AbortSignal) => request<StoreData>("/api/store", { signal }),

  createOrder: (input: CheckoutInput) =>
    request<CreatedOrder>("/api/orders", { method: "POST", body: input }),

  adminStatus: () => request<{ initialized: boolean; storeName: string }>("/admin/status"),

  setup: (username: string, password: string) =>
    request<{ token: string }>("/admin/setup", {
      method: "POST",
      body: { username, password },
    }),

  login: (username: string, password: string) =>
    request<{ token: string }>("/admin/login", {
      method: "POST",
      body: { username, password },
    }),

  logout: () => request<{ ok: boolean }>("/admin/logout", { method: "POST", admin: true }),

  session: () => request<{ ok: boolean }>("/admin/session", { admin: true }),

  listOrders: () => request<AdminOrder[]>("/admin/orders", { admin: true }),

  listExpenses: () => request<Expense[]>("/admin/finance/expenses", { admin: true }),

  addExpense: (input: { description: string; amount: number }) =>
    request<Expense>("/admin/finance/expenses", { method: "POST", body: input, admin: true }),

  deleteExpense: (id: string) =>
    request<{ ok: boolean }>(`/admin/finance/expenses/${id}`, { method: "DELETE", admin: true }),

  setOrderStatus: (id: string, status: OrderStatus) =>
    request<{ ok: boolean; status: OrderStatus }>(`/admin/orders/${id}`, {
      method: "PATCH",
      body: { status },
      admin: true,
    }),

  listProducts: () => request<Product[]>("/admin/products", { admin: true }),

  createProduct: (input: ProductInput) =>
    request<Product>("/admin/products", { method: "POST", body: input, admin: true }),

  updateProduct: (id: string, input: ProductInput) =>
    request<Product>(`/admin/products/${id}`, { method: "PATCH", body: input, admin: true }),

  deleteProduct: (id: string) =>
    request<{ ok: boolean }>(`/admin/products/${id}`, { method: "DELETE", admin: true }),

  getSettings: () => request<StoreSettings>("/admin/settings", { admin: true }),

  saveSettings: (settings: StoreSettings) =>
    request<StoreSettings>("/admin/settings", {
      method: "PUT",
      body: settings,
      admin: true,
    }),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean }>("/admin/password", {
      method: "POST",
      body: { currentPassword, newPassword },
      admin: true,
    }),

  uploadProductImage: (image: Blob) =>
    request<{ imagePath: string }>("/admin/uploads", {
      method: "POST",
      rawBody: image,
      contentType: "image/jpeg",
      admin: true,
    }),
};
