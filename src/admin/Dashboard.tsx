import { useEffect, useState } from "react";
import {
  ClipboardList,
  Calculator,
  Inbox,
  LayoutGrid,
  Loader2,
  LogOut,
  Package,
  RefreshCw,
  Settings,
  Store,
  Wallet,
} from "lucide-react";
import { api } from "../lib/api";
import { errorText, isUnauthorized } from "../lib/errors";
import { money } from "../lib/format";
import { Toast, useToast } from "../lib/toast";
import type { AdminOrder, OrderStatus, Product, StoreSettings } from "../lib/types";
import AdminOrders from "./AdminOrders";
import AdminProducts from "./AdminProducts";
import AdminSettings from "./AdminSettings";
import AdminFinance from "./AdminFinance";

type Tab = "orders" | "products" | "finance" | "settings";

const tabs: { id: Tab; label: string; icon: typeof ClipboardList }[] = [
  { id: "orders", label: "الطلبات", icon: ClipboardList },
  { id: "products", label: "المنتجات", icon: Package },
  { id: "finance", label: "الحسابات", icon: Calculator },
  { id: "settings", label: "الإعدادات", icon: Settings },
];

export default function Dashboard({
  storeName,
  onLogout,
  onExpired,
}: {
  storeName: string;
  onLogout: () => void;
  onExpired: () => void;
}) {
  const [tab, setTab] = useState<Tab>("orders");
  const [orders, setOrders] = useState<AdminOrder[] | null>(null);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [period, setPeriod] = useState<"7" | "30" | "all">("30");
  const toast = useToast();

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    Promise.all([api.listOrders(), api.listProducts(), api.getSettings()])
      .then(([orderList, productList, storeSettings]) => {
        if (!alive) return;
        setOrders(orderList);
        setProducts(productList);
        setSettings(storeSettings);
      })
      .catch((loadError) => {
        if (!alive) return;
        if (isUnauthorized(loadError)) {
          onExpired();
          return;
        }
        setError(errorText(loadError));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [reload]);

  const newCount = orders?.filter((order) => order.status === "new").length ?? 0;
  const activeCount =
    orders?.filter((order) => order.status === "new" || order.status === "confirmed" || order.status === "shipped")
      .length ?? 0;
  const periodStart = period === "all" ? 0 : Date.now() - Number(period) * 86400000;
  const periodOrders = orders?.filter((order) => Date.parse(order.createdAt) >= periodStart) ?? [];
  const deliveredRevenue = periodOrders
    .filter((order) => order.status === "delivered")
    .reduce((sum, order) => sum + order.total, 0);
  const activeProducts = products?.filter((product) => product.isActive).length ?? 0;

  async function changeStatus(id: string, status: OrderStatus) {
    try {
      await api.setOrderStatus(id, status);
      setOrders((previous) =>
        previous ? previous.map((order) => (order.id === id ? { ...order, status } : order)) : previous,
      );
      toast.show("تم تحديث حالة الطلب");
    } catch (statusError) {
      if (isUnauthorized(statusError)) onExpired();
      else toast.show(errorText(statusError));
    }
  }

  function productSaved(product: Product) {
    setProducts((previous) => {
      if (!previous) return [product];
      const exists = previous.some((item) => item.id === product.id);
      return exists ? previous.map((item) => (item.id === product.id ? product : item)) : [product, ...previous];
    });
  }

  function productDeleted(id: string) {
    setProducts((previous) => (previous ? previous.filter((item) => item.id !== id) : previous));
  }

  function settingsSaved(next: StoreSettings) {
    setSettings(next);
    toast.show("تم حفظ إعدادات المتجر");
  }

  return (
    <div className="admin-shell">
      <header className="admin-top">
        <span className="brand-mark" aria-hidden="true">
          م
        </span>
        <div>
          <div className="brand-name" style={{ fontSize: "1.05rem", lineHeight: 1.3 }}>
            {storeName}
          </div>
          <div className="brand-sub" style={{ letterSpacing: "0.02em" }}>
            لوحة التحكم
          </div>
        </div>
        <div className="spacer" />
        <a className="btn btn-ghost btn-sm" href="#/">
          <Store size={15} /> المتجر
        </a>
        <button
          className="icon-button"
          onClick={() => setReload((n) => n + 1)}
          aria-label="تحديث البيانات"
          title="تحديث"
        >
          <RefreshCw size={17} />
        </button>
        <button className="icon-button" onClick={onLogout} aria-label="تسجيل الخروج" title="خروج">
          <LogOut size={17} />
        </button>
      </header>

      <div className="admin-content">
        <div className="stat-grid">
          <div className="stat-card">
            <span className="label">
              <Inbox size={14} /> طلبات جديدة
            </span>
            <span className="value gold">{newCount}</span>
            <span className="sub">مستنية تأكيد</span>
          </div>
          <div className="stat-card">
            <span className="label">
              <ClipboardList size={14} /> طلبات شغّالة
            </span>
            <span className="value">{activeCount}</span>
            <span className="sub">جديد + مؤكد + مشحون</span>
          </div>
          <div className="stat-card">
            <span className="label">
              <Wallet size={14} /> إيرادات مستلمة
            </span>
            <span className="value">{money(deliveredRevenue)}</span>
            <span className="sub">{periodOrders.filter((order) => order.status === "delivered").length} طلبًا · حسب الفترة</span>
          </div>
          <div className="stat-card">
            <span className="label">
              <LayoutGrid size={14} /> منتجات منشورة
            </span>
            <span className="value">{activeProducts}</span>
            <span className="sub">ظاهرة في المتجر</span>
          </div>
        </div>

        <div className="period-tools" role="group" aria-label="فترة ملخص المبيعات">
          <span>فترة الملخص</span>
          {[{ id: "7", label: "آخر ٧ أيام" }, { id: "30", label: "آخر ٣٠ يوم" }, { id: "all", label: "كل الفترات" }].map((item) =>
            <button key={item.id} className="chip" aria-pressed={period === item.id} onClick={() => setPeriod(item.id as typeof period)}>{item.label}</button>)}
        </div>

        <div className="admin-tabs" role="tablist" aria-label="أقسام لوحة التحكم">
          {tabs.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
              >
                <Icon size={15} />
                {item.label}
                {item.id === "orders" && newCount > 0 && <span className="cart-count" style={{ position: "static", inset: "auto" }}>{newCount}</span>}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="form-error">
            {error}{" "}
            <button className="btn btn-sm btn-outline" onClick={() => setReload((n) => n + 1)} style={{ marginInlineStart: 8 }}>
              جرب تاني
            </button>
          </div>
        )}

        {loading && (
          <div className="center-pad">
            <Loader2 size={26} className="spin" />
            <span>بنحمّل البيانات...</span>
          </div>
        )}

        {!loading && !error && tab === "orders" && (
          <AdminOrders orders={orders ?? []} onStatusChange={changeStatus} onAddProduct={() => setTab("products")} />
        )}
        {!loading && !error && tab === "products" && (
          <AdminProducts products={products ?? []} onSaved={productSaved} onDeleted={productDeleted} onExpired={onExpired} />
        )}
        {!loading && !error && tab === "finance" && (
          <AdminFinance orders={orders ?? []} onExpired={onExpired} />
        )}
        {!loading && !error && tab === "settings" && settings && (
          <AdminSettings settings={settings} onSaved={settingsSaved} onExpired={onExpired} storeName={storeName} />
        )}
      </div>

      <Toast text={toast.text} />
    </div>
  );
}
