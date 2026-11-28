// إعادة تعبئة بيانات العرض المحلية فقط — لا تُنشر.
const BASE = "http://127.0.0.1:8000/functions/v1/app";

async function call(path, { method = "GET", body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (token) headers["x-admin-token"] = token;
  const response = await fetch(BASE + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json().catch(() => null) };
}

const login = await call("/admin/login", {
  method: "POST",
  body: { username: "misk_admin", password: "Misk2026!" },
});
if (login.status !== 200) {
  console.log("login failed", login.status, login.data);
  process.exit(1);
}
const token = login.data.token;

const current = await call("/admin/settings", { token });
console.log("current settings:", current.data);

await call("/admin/settings", {
  method: "PUT",
  token,
  body: {
    name: "مسك",
    tagline: current.data?.tagline || "قطع مختارة بعناية وتوصيل لكل محافظات مصر",
    deliveryFee: current.data?.deliveryFee ?? 50,
    whatsapp: current.data?.whatsapp || "",
    isOpen: current.data?.isOpen ?? true,
  },
});

const store = await call("/");
const existing = new Set((store.data?.products ?? []).map((item) => item.name));
const catalog = [
  { name: "عطر عود ملكي 50 مل", category: "عطور", price: 420, description: "عطر شرقي ثابت بريحة العود والمسك، مناسب للمناسبات والمساء." },
  { name: "ساعة جلد كلاسيك", category: "إكسسوارات", price: 650, description: "ساعة بسوار جلد طبيعي ومينا بسيط، شكل أنيق لكل يوم." },
  { name: "شنطة كتف صغيرة", category: "شنط", price: 380, description: "شنطة عملية بحجم مناسب للخروج، بخامة متينة وسحاب محكم." },
  { name: "سبحة كهرمان", category: "إكسسوارات", price: 240, description: "سبحة بحبات كهرمان لونها دافئ وحجم مريح في الإيد." },
  { name: "نظارة شمس كلاسيك", category: "إكسسوارات", price: 290, description: "عدسات حماية من الشمس بإطار خفيف يناسب أغلب الوشوش." },
  { name: "طقم أكواب سيراميك", category: "البيت", price: 180, description: "طقم 4 أكواب سيراميك بلمسة يدوية، مناسب للقهوة والشاي." },
];
for (const item of catalog) {
  if (existing.has(item.name)) continue;
  const created = await call("/admin/products", {
    method: "POST",
    token,
    body: { ...item, imagePath: "", isActive: true },
  });
  console.log("added", item.name, created.status);
}

const after = await call("/");
console.log("products now:", after.data?.products?.length, "name:", after.data?.settings?.name);
