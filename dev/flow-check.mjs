// فحص محلي للمسار الكامل: منتج ← طلب ← لوحة تحكم ← صورة.
const BASE = "http://127.0.0.1:8000/functions/v1/app";
const ORIGIN = "http://127.0.0.1:8000";
let passed = 0;
let failed = 0;

function check(name, condition, extra = "") {
  if (condition) {
    passed += 1;
    console.log(`PASS  ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL  ${name} ${extra}`);
  }
}

async function call(path, { method = "GET", body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (token) headers["x-admin-token"] = token;
  const response = await fetch(BASE + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: response.status, data };
}

const status = await call("/admin/status");
check("حالة غير مهيأة", status.status === 200 && status.data.initialized === false, JSON.stringify(status.data));

const noAuth = await call("/admin/orders");
check("منع الوصول بدون جلسة", noAuth.status === 401, String(noAuth.status));

const setup = await call("/admin/setup", {
  method: "POST",
  body: { username: "misk_admin", password: "Misk2026!" },
});
check("إنشاء حساب المدير", setup.status === 201 && typeof setup.data.token === "string");
const token = setup.data?.token;

const again = await call("/admin/setup", {
  method: "POST",
  body: { username: "other", password: "Another123" },
});
check("منع إنشاء حساب تاني", again.status === 409, String(again.status));

const wrong = await call("/admin/login", { method: "POST", body: { username: "misk_admin", password: "wrong-pass" } });
check("رفض كلمة مرور غلط", wrong.status === 401);

const login = await call("/admin/login", { method: "POST", body: { username: "MISK_ADMIN", password: "Misk2026!" } });
check("تسجيل الدخول", login.status === 200 && typeof login.data.token === "string");
const token2 = login.data?.token;

const settings = await call("/admin/settings", { token });
check("قراءة الإعدادات الافتراضية", settings.status === 200 && settings.data.name === "مسك" && settings.data.isOpen === true);

const p1 = await call("/admin/products", {
  method: "POST",
  token,
  body: { name: "عطر شرقي 50 مل", category: "عطور", price: 250, description: "ثبات طويل", imagePath: "", isActive: true },
});
check("إضافة منتج منشور", p1.status === 201 && p1.data.isActive === true, JSON.stringify(p1.data));

const p2 = await call("/admin/products", {
  method: "POST",
  token,
  body: { name: "منتج مخفي", category: "أخرى", price: 90, description: "", imagePath: "", isActive: false },
});
check("إضافة منتج مخفي", p2.status === 201);

const badPrice = await call("/admin/products", {
  method: "POST",
  token,
  body: { name: "سعر غلط", category: "أخرى", price: 0, description: "", imagePath: "", isActive: true },
});
check("رفض سعر صفر", badPrice.status === 400);

const store = await call("/api/store");
check(
  "المتجر العام يعرض المنشور فقط",
  store.status === 200 && store.data.products.length === 1 && store.data.products[0].id === p1.data.id,
  JSON.stringify(store.data?.products?.length),
);

const order = await call("/api/orders", {
  method: "POST",
  body: {
    customerName: "أحمد محمد",
    phone: "+20 101 234 5678",
    address: "القاهرة، مدينة نصر، شارع عباس العقاد، عمارة 12، الدور 3",
    notes: "كلمني بعد 6",
    items: [{ id: p1.data.id, qty: 2 }],
  },
});
check(
  "إنشاء طلب وإجمالي صحيح",
  order.status === 201 &&
    order.data.orderNumber === 1001 &&
    order.data.subtotal === 500 &&
    order.data.deliveryFee === 50 &&
    order.data.total === 550,
  JSON.stringify(order.data),
);

const hiddenOrder = await call("/api/orders", {
  method: "POST",
  body: {
    customerName: "تجربة",
    phone: "01012345678",
    address: "الإسكندرية، سموحة، شارع فؤاد، عمارة 5",
    notes: "",
    items: [{ id: p2.data.id, qty: 1 }],
  },
});
check("رفض طلب منتج مخفي", hiddenOrder.status === 409, JSON.stringify(hiddenOrder.data));

const badPhone = await call("/api/orders", {
  method: "POST",
  body: {
    customerName: "تجربة",
    phone: "12345",
    address: "الإسكندرية، سموحة، شارع فؤاد، عمارة 5",
    notes: "",
    items: [{ id: p1.data.id, qty: 1 }],
  },
});
check("رفض رقم غير صحيح", badPhone.status === 400 && badPhone.data.error === "invalid_phone");

const orders = await call("/admin/orders", { token });
check(
  "ظهور الطلب في لوحة التحكم",
  orders.status === 200 && orders.data.length === 1 && orders.data[0].phone === "01012345678" && orders.data[0].items[0].qty === 2,
  JSON.stringify(orders.data),
);

const shipped = await call(`/admin/orders/${orders.data[0].id}`, { method: "PATCH", token, body: { status: "shipped" } });
check("تغيير حالة الطلب", shipped.status === 200 && shipped.data.status === "shipped");

const badStatus = await call(`/admin/orders/${orders.data[0].id}`, { method: "PATCH", token, body: { status: "weird" } });
check("رفض حالة غير معروفة", badStatus.status === 400);

const closed = await call("/admin/settings", {
  method: "PUT",
  token,
  body: { name: "مسك", tagline: "قطع مختارة", deliveryFee: 60, whatsapp: "01012345678", isOpen: false },
});
check("إغلاق المتجر", closed.status === 200 && closed.data.isOpen === false && closed.data.deliveryFee === 60);

const closedOrder = await call("/api/orders", {
  method: "POST",
  body: {
    customerName: "تجربة",
    phone: "01012345678",
    address: "الإسكندرية، سموحة، شارع فؤاد، عمارة 5",
    notes: "",
    items: [{ id: p1.data.id, qty: 1 }],
  },
});
check("منع الطلبات والمتجر مغلق", closedOrder.status === 409 && closedOrder.data.error === "store_closed");

await call("/admin/settings", {
  method: "PUT",
  token,
  body: { name: "مسك", tagline: "قطع مختارة", deliveryFee: 60, whatsapp: "01012345678", isOpen: true },
});

const bytes = new TextEncoder().encode("fake-jpeg-bytes-for-local-check");
const intent = await call("/admin/uploads", { method: "POST", token, body: { size: bytes.length } });
check("استلام رابط رفع", intent.status === 201 && typeof intent.data.signedUrl === "string");

const put = await fetch(ORIGIN + intent.data.signedUrl, {
  method: "PUT",
  headers: { "content-type": "image/jpeg" },
  body: bytes,
});
check("رفع الصورة", put.ok, String(put.status));

const complete = await call("/admin/uploads/complete", {
  method: "POST",
  token,
  body: { objectPath: intent.data.objectPath, size: bytes.length },
});
check("تأكيد الصورة", complete.status === 200 && complete.data.imagePath === intent.data.objectPath);

const image = await fetch(`${BASE}/images/${complete.data.imagePath}`);
check("تقديم الصورة للعامة", image.status === 200 && image.headers.get("content-type") === "image/jpeg");

const withImage = await call(`/admin/products/${p1.data.id}`, {
  method: "PATCH",
  token,
  body: {
    name: "عطر شرقي 50 مل",
    category: "عطور",
    price: 260,
    description: "ثبات طويل",
    imagePath: complete.data.imagePath,
    isActive: true,
  },
});
check("ربط الصورة بالمنتج", withImage.status === 200 && withImage.data.imagePath === complete.data.imagePath && withImage.data.price === 260);

const secondIntent = await call("/admin/uploads", { method: "POST", token, body: { size: bytes.length } });
await fetch(ORIGIN + secondIntent.data.signedUrl, { method: "PUT", headers: { "content-type": "image/jpeg" }, body: bytes });
const secondComplete = await call("/admin/uploads/complete", {
  method: "POST",
  token,
  body: { objectPath: secondIntent.data.objectPath, size: bytes.length },
});
await call(`/admin/products/${p1.data.id}`, {
  method: "PATCH",
  token,
  body: {
    name: "عطر شرقي 50 مل",
    category: "عطور",
    price: 260,
    description: "ثبات طويل",
    imagePath: secondComplete.data.imagePath,
    isActive: true,
  },
});
const oldImage = await fetch(`${BASE}/images/${complete.data.imagePath}`);
check("حذف الصورة القديمة عند الاستبدال", oldImage.status === 404, String(oldImage.status));

const deleted = await call(`/admin/products/${p2.data.id}`, { method: "DELETE", token });
check("حذف منتج", deleted.status === 200);

const password = await call("/admin/password", {
  method: "POST",
  token,
  body: { currentPassword: "Misk2026!", newPassword: "NewMisk2026!" },
});
check("تغيير كلمة المرور", password.status === 200);

const oldLogin = await call("/admin/login", { method: "POST", body: { username: "misk_admin", password: "Misk2026!" } });
check("كلمة المرور القديمة اتلغت", oldLogin.status === 401);

const newLogin = await call("/admin/login", { method: "POST", body: { username: "misk_admin", password: "NewMisk2026!" } });
check("الدخول بكلمة المرور الجديدة", newLogin.status === 200);

const logout = await call("/admin/logout", { method: "POST", token });
check("تسجيل الخروج", logout.status === 200);
const afterLogout = await call("/admin/orders", { token });
check("الجلسة اتلغت بعد الخروج", afterLogout.status === 401);

const session = await call("/admin/session", { token: token2 });
check("جلسة تانية لسه صالحة", session.status === 200);

console.log(`\nنتيجة: ${passed} ناجح، ${failed} فاشل`);
process.exit(failed ? 1 : 0);
