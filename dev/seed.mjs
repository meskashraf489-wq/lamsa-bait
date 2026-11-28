// بيانات تجريبية محلية فقط للفحص البصري — لا تُنشر.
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

const setup = await call("/admin/setup", {
  method: "POST",
  body: { username: "misk_admin", password: "Misk2026!" },
});
if (setup.status !== 201) {
  console.log("seed: already initialized", setup.status, setup.data);
  process.exit(0);
}
const token = setup.data.token;

await call("/admin/settings", {
  method: "PUT",
  token,
  body: {
    name: "مسك",
    tagline: "قطع مختارة بعناية وتوصيل لكل محافظات مصر",
    deliveryFee: 50,
    whatsapp: "01012345678",
    isOpen: true,
  },
});

const catalog = [
  { name: "عطر عود ملكي 50 مل", category: "عطور", price: 420, description: "عطر شرقي ثابت بريحة العود والمسك، مناسب للمناسبات والمساء." },
  { name: "ساعة جلد كلاسيك", category: "إكسسوارات", price: 650, description: "ساعة بسوار جلد طبيعي ومينا بسيط، شكل أنيق لكل يوم." },
  { name: "شنطة كتف صغيرة", category: "شنط", price: 380, description: "شنطة عملية بحجم مناسب للخروج، بخامة متينة وسحاب محكم." },
  { name: "سبحة كهرمان", category: "إكسسوارات", price: 240, description: "سبحة بحبات كهرمان لونها دافئ وحجم مريح في الإيد." },
  { name: "نظارة شمس كلاسيك", category: "إكسسوارات", price: 290, description: "عدسات حماية من الشمس بإطار خفيف يناسب أغلب الوشوش." },
  { name: "طقم أكواب سيراميك", category: "البيت", price: 180, description: "طقم 4 أكواب سيراميك بلمسة يدوية، مناسب للقهوة والشاي." },
];
const products = [];
for (const item of catalog) {
  const created = await call("/admin/products", {
    method: "POST",
    token,
    body: { ...item, imagePath: "", isActive: true },
  });
  products.push(created.data);
}
await call("/admin/products", {
  method: "POST",
  token,
  body: { name: "عطر تجريبي مخفي", category: "عطور", price: 100, description: "منتج مخفي للفحص", imagePath: "", isActive: false },
});

const orders = [
  {
    customerName: "أحمد سيد",
    phone: "01012345678",
    address: "القاهرة، مدينة نصر، شارع عباس العقاد، عمارة 12، الدور 3، شقة 7",
    notes: "كلمني بعد 6 المغرب",
    items: [
      { id: products[0].id, qty: 1 },
      { id: products[1].id, qty: 1 },
    ],
  },
  {
    customerName: "منى عبد الله",
    phone: "01198765432",
    address: "الجيزة، المهندسين، شارع جامعة الدول، برج النيل، الدور 8",
    notes: "",
    items: [{ id: products[2].id, qty: 2 }],
  },
  {
    customerName: "محمود فتحي",
    phone: "01234567890",
    address: "الإسكندرية، سموحة، شارع فوزي معاذ، عمارة 9، الدور 2",
    notes: "هدية، لو ممكن تغلف",
    items: [{ id: products[3].id, qty: 1 }],
  },
];
const createdOrders = [];
for (const order of orders) {
  const result = await call("/api/orders", { method: "POST", body: order });
  createdOrders.push(result.data);
}
if (createdOrders[2]?.orderNumber) {
  const list = await call("/admin/orders", { token });
  const delivered = list.data.find((order) => order.orderNumber === createdOrders[2].orderNumber);
  await call(`/admin/orders/${delivered.id}`, { method: "PATCH", token, body: { status: "delivered" } });
  const confirmed = list.data.find((order) => order.orderNumber === createdOrders[1].orderNumber);
  await call(`/admin/orders/${confirmed.id}`, { method: "PATCH", token, body: { status: "confirmed" } });
}

console.log("تم تجهيز بيانات الفحص المحلية.");
