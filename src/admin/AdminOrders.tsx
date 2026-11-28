import { useMemo, useState } from "react";
import { ClipboardList, MessageCircle, PackagePlus, Phone, Search } from "lucide-react";
import { dateTime, money, orderNo, waLink } from "../lib/format";
import { ORDER_STATUSES, statusLabel } from "../lib/types";
import type { AdminOrder, OrderStatus } from "../lib/types";

type Props = {
  orders: AdminOrder[];
  onStatusChange: (id: string, status: OrderStatus) => Promise<void>;
  onAddProduct: () => void;
};

const filters: { value: "all" | OrderStatus; label: string }[] = [
  { value: "all", label: "الكل" },
  ...ORDER_STATUSES,
];

export default function AdminOrders({ orders, onStatusChange, onAddProduct }: Props) {
  const [filter, setFilter] = useState<"all" | OrderStatus>("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const [busyId, setBusyId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const order of orders) map.set(order.status, (map.get(order.status) ?? 0) + 1);
    return map;
  }, [orders]);

  const visible = orders
    .filter((order) => filter === "all" || order.status === filter)
    .filter((order) => {
      const needle = search.trim().toLowerCase();
      return !needle || [orderNo(order.orderNumber), order.customerName, order.phone, order.address]
        .some((value) => value.toLowerCase().includes(needle));
    })
    .sort((a, b) => (sort === "newest" ? -1 : 1) * (Date.parse(a.createdAt) - Date.parse(b.createdAt)));

  async function update(order: AdminOrder, status: OrderStatus) {
    if (status === order.status || busyId) return;
    setBusyId(order.id);
    try {
      await onStatusChange(order.id, status);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="stack">
      <div className="order-tools">
        <label className="order-search">
          <Search size={16} aria-hidden="true" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحث برقم الطلب أو اسم العميل أو هاتفه" aria-label="البحث في الطلبات" />
        </label>
        <select className="status-select" value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} aria-label="ترتيب الطلبات">
          <option value="newest">الأحدث أولًا</option>
          <option value="oldest">الأقدم أولًا</option>
        </select>
      </div>
      <div className="chips" role="group" aria-label="تصفية الطلبات">
        {filters.map((item) => (
          <button
            key={item.value}
            className="chip"
            aria-pressed={filter === item.value}
            onClick={() => setFilter(item.value)}
          >
            {item.label}
            {item.value !== "all" && (counts.get(item.value) ?? 0) > 0 && (
              <span style={{ opacity: 0.75 }}> · {counts.get(item.value)}</span>
            )}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="empty-store">
          <ClipboardList size={38} />
          <h3>{orders.length === 0 ? "لسه مفيش طلبات" : "مفيش طلبات مطابقة"}</h3>
          <p>
            {orders.length === 0
              ? "أول ما حد يطلب من المتجر، الطلب هيظهر هنا فورًا."
              : "غيّر البحث أو الحالة المختارة عشان تظهر الطلبات."}
          </p>
          {orders.length === 0 && (
            <button className="btn btn-outline btn-sm" style={{ marginTop: 14 }} onClick={onAddProduct}>
              <PackagePlus size={15} /> اضبط منتجاتك
            </button>
          )}
        </div>
      ) : (
        visible.map((order) => (
          <article className="admin-order" key={order.id}>
            <div className="admin-order-head">
              <span className="num">{orderNo(order.orderNumber)}</span>
              <span className="date">{dateTime(order.createdAt)}</span>
              <span className="spacer" />
              <span className={`status-pill status-${order.status}`}>{statusLabel(order.status)}</span>
            </div>

            <div className="customer-box">
              <div>
                <b>{order.customerName}</b>
                {" · "}
                <a href={`tel:${order.phone}`}>
                  <Phone size={12} style={{ display: "inline", verticalAlign: "-1px" }} /> {order.phone}
                </a>
              </div>
              <div>{order.address}</div>
              {order.notes && (
                <div>
                  <b>ملاحظات:</b> {order.notes}
                </div>
              )}
            </div>

            <div>
              {order.items.map((item) => (
                <div className="order-line" key={item.id}>
                  <span>
                    {item.name} <span className="qty-tag">×{item.qty}</span>
                  </span>
                  <span>{money(item.price * item.qty)}</span>
                </div>
              ))}
            </div>

            <div className="order-summary-row">
              <span>
                المنتجات {money(order.subtotal)} · التوصيل {money(order.deliveryFee)}
              </span>
              <span>
                الإجمالي <b>{money(order.total)}</b>
              </span>
            </div>

            <div className="order-actions">
              <label className="sr-only" htmlFor={`status-${order.id}`}>
                حالة الطلب {orderNo(order.orderNumber)}
              </label>
              <select
                id={`status-${order.id}`}
                className="status-select"
                value={order.status}
                disabled={busyId === order.id}
                onChange={(event) => update(order, event.target.value as OrderStatus)}
              >
                {ORDER_STATUSES.map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </select>
              <a
                className="btn btn-outline btn-sm"
                href={waLink(
                  order.phone,
                  `أهلًا ${order.customerName.split(" ")[0]}، بخصوص طلبك ${orderNo(order.orderNumber)} من مسك — عايزين نأكد الطلب وعنوان التوصيل.`,
                )}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle size={15} /> واتساب
              </a>
            </div>
          </article>
        ))
      )}
    </div>
  );
}
