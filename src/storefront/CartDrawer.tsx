import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Minus, Plus, ShoppingBag, Trash2, Truck, X } from "lucide-react";
import { api, imageUrl } from "../lib/api";
import { errorText } from "../lib/errors";
import { money } from "../lib/format";
import type { CartLine, CreatedOrder, CustomerProfile, StoreSettings } from "../lib/types";

type Props = {
  open: boolean;
  settings: StoreSettings;
  cart: CartLine[];
  onClose: () => void;
  onQty: (id: string, qty: number) => void;
  onRemove: (id: string) => void;
  onOrdered: (order: CreatedOrder) => void;
  customer: CustomerProfile | null;
};

type Step = "cart" | "form" | "done";

const MAX_QTY = 20;

export default function CartDrawer({ open, settings, cart, onClose, onQty, onRemove, onOrdered, customer }: Props) {
  const [step, setStep] = useState<Step>("cart");
  const [created, setCreated] = useState<CreatedOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (open) {
      setStep("cart");
      setCreated(null);
      setFormError(null);
      if (customer) { setCustomerName(customer.name); setPhone(customer.phone); setAddress(customer.address); }
    }
  }, [open, customer]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  const subtotal = cart.reduce((sum, line) => sum + line.product.price * line.qty, 0);
  const deliveryFee = cart.length ? settings.deliveryFee : 0;
  const total = subtotal + deliveryFee;

  const phoneDigits = phone.replace(/[^\d]/g, "");
  const nameOk = customerName.trim().length >= 2;
  const phoneOk = /^(20)?01[0125][0-9]{8}$/.test(phoneDigits);
  const addressOk = address.trim().length >= 8;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setTouched(true);
    setFormError(null);
    if (!nameOk || !phoneOk || !addressOk) return;
    if (!settings.isOpen) {
      setFormError("المتجر مقفول حاليًا ومش بيستقبل طلبات. جرب تاني بعد شوية.");
      return;
    }
    setBusy(true);
    try {
      const order = await api.createOrder({
        customerName: customerName.trim(),
        phone,
        address: address.trim(),
        notes: notes.trim(),
        items: cart.map((line) => ({ id: line.product.id, qty: line.qty })),
      });
      setCreated(order);
      setStep("done");
      onOrdered(order);
    } catch (error) {
      setFormError(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="overlay" onClick={() => !busy && onClose()} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="سلة المشتريات">
        <div className="drawer-head">
          {step === "form" && (
            <button className="icon-button" onClick={() => setStep("cart")} aria-label="رجوع للسلة">
              <ArrowRight size={19} />
            </button>
          )}
          <h2 style={step === "form" ? { flex: 1 } : undefined}>
            {step === "done" ? "تم استلام طلبك" : step === "form" ? "بيانات التوصيل" : "سلة المشتريات"}
          </h2>
          <button className="icon-button" onClick={onClose} aria-label="إغلاق" disabled={busy}>
            <X size={19} />
          </button>
        </div>

        {step === "cart" && (
          <>
            <div className="drawer-body">
              {cart.length === 0 ? (
                <div className="center-pad">
                  <ShoppingBag size={38} strokeWidth={1.4} />
                  <p>السلة فاضية لسه.</p>
                  <button className="btn btn-outline btn-sm" onClick={onClose}>
                    اختار منتجات
                  </button>
                </div>
              ) : (
                cart.map((line) => (
                  <div className="cart-item" key={line.product.id}>
                    <div className="cart-item-thumb">
                      {line.product.imagePath ? (
                        <img src={imageUrl(line.product.imagePath)} alt="" loading="lazy" />
                      ) : (
                        line.product.name.slice(0, 1)
                      )}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="cart-item-name">{line.product.name}</div>
                      <div className="cart-item-price">{money(line.product.price)}</div>
                      <div className="qty" style={{ marginTop: 7, width: "fit-content" }}>
                        <button
                          onClick={() => onQty(line.product.id, line.qty - 1)}
                          disabled={line.qty <= 1}
                          aria-label="تقليل الكمية"
                        >
                          <Minus size={14} />
                        </button>
                        <span>{line.qty}</span>
                        <button
                          onClick={() => onQty(line.product.id, line.qty + 1)}
                          disabled={line.qty >= MAX_QTY}
                          aria-label="زيادة الكمية"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    </div>
                    <button
                      className="icon-action danger"
                      onClick={() => onRemove(line.product.id)}
                      aria-label={`حذف ${line.product.name}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))
              )}
            </div>
            {cart.length > 0 && (
              <div className="drawer-foot">
                <div className="cart-totals">
                  <div>
                    <span>المنتجات</span>
                    <span>{money(subtotal)}</span>
                  </div>
                  <div>
                    <span>التوصيل</span>
                    <span>{deliveryFee ? money(deliveryFee) : "مجاني"}</span>
                  </div>
                  <div className="total">
                    <span>الإجمالي</span>
                    <span>{money(total)}</span>
                  </div>
                </div>
                <button
                  className="btn btn-gold btn-block"
                  onClick={() => setStep("form")}
                  disabled={!settings.isOpen}
                >
                  {settings.isOpen ? "إتمام الطلب" : "المتجر مقفول مؤقتًا"}
                </button>
                <div className="cod-note">
                  <Truck size={16} />
                  <span>الدفع عند الاستلام. بنتأكد من الطلب بالتليفون قبل الشحن.</span>
                </div>
              </div>
            )}
          </>
        )}

        {step === "form" && (
          <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
            <div className="drawer-body">
              <div className="field">
                <label htmlFor="co-name">
                  الاسم <span className="req">*</span>
                </label>
                <input
                  id="co-name"
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                  placeholder="اسمك الكامل"
                  autoComplete="name"
                  aria-invalid={touched && !nameOk}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="co-phone">
                  رقم الموبايل <span className="req">*</span>
                </label>
                <input
                  id="co-phone"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="01012345678"
                  inputMode="tel"
                  autoComplete="tel"
                  dir="ltr"
                  style={{ textAlign: "right" }}
                  aria-invalid={touched && !phoneOk}
                  required
                />
                <span className="hint">هنكلمك على الرقم ده لتأكيد الطلب.</span>
              </div>
              <div className="field">
                <label htmlFor="co-address">
                  العنوان بالتفصيل <span className="req">*</span>
                </label>
                <textarea
                  id="co-address"
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                  placeholder="المحافظة، المدينة، الشارع، رقم العمارة، الدور، علامة مميزة"
                  autoComplete="street-address"
                  aria-invalid={touched && !addressOk}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="co-notes">ملاحظات (اختياري)</label>
                <textarea
                  id="co-notes"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="وقت التوصيل المناسب، أو أي تفاصيل تانية"
                  style={{ minHeight: 64 }}
                />
              </div>

              <div className="cart-totals">
                <div>
                  <span>المنتجات ({cart.reduce((sum, line) => sum + line.qty, 0)} قطعة)</span>
                  <span>{money(subtotal)}</span>
                </div>
                <div>
                  <span>التوصيل</span>
                  <span>{deliveryFee ? money(deliveryFee) : "مجاني"}</span>
                </div>
                <div className="total">
                  <span>الإجمالي (دفع عند الاستلام)</span>
                  <span>{money(total)}</span>
                </div>
              </div>

              {formError && <div className="form-error">{formError}</div>}
            </div>
            <div className="drawer-foot">
              <button className="btn btn-gold btn-block" type="submit" disabled={busy}>
                {busy ? "بنسجّل طلبك..." : `تأكيد الطلب · ${money(total)}`}
              </button>
              <div className="cod-note">
                <Truck size={16} />
                <span>مش هتدفع حاجة دلوقتي. الدفع كاش للمندوب وقت الاستلام.</span>
              </div>
            </div>
          </form>
        )}

        {step === "done" && created && (
          <div className="drawer-body" style={{ justifyContent: "center" }}>
            <div className="order-success">
              <div className="success-mark">
                <CheckCircle2 size={32} />
              </div>
              <h3>وصلنا طلبك يا {customerName.trim().split(" ")[0]}!</h3>
              <p className="muted small">رقم الطلب</p>
              <div className="order-num">#{created.orderNumber}</div>
              <div className="success-box">
                <div>
                  الإجمالي: <strong>{money(created.total)}</strong> (شامل التوصيل)
                </div>
                <div>هنكلمك على {phone.trim()} لتأكيد الطلب وتحديد معاد التوصيل.</div>
                <div>الدفع كاش عند الاستلام.</div>
              </div>
            </div>
          </div>
        )}

        {step === "done" && (
          <div className="drawer-foot">
            <button className="btn btn-gold btn-block" onClick={onClose}>
              تمام، كمّل تسوق
            </button>
          </div>
        )}
      </aside>
    </>
  );
}
