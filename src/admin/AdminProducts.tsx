import { useRef, useState } from "react";
import { ImagePlus, Loader2, Package, Pencil, Plus, Trash2, X } from "lucide-react";
import { api, imageUrl } from "../lib/api";
import { errorText, isUnauthorized } from "../lib/errors";
import { money } from "../lib/format";
import { uploadProductImage } from "../lib/image";
import type { Product, ProductInput } from "../lib/types";

type Props = {
  products: Product[];
  onSaved: (product: Product) => void;
  onDeleted: (id: string) => void;
  onExpired: () => void;
};

export default function AdminProducts({ products, onSaved, onDeleted, onExpired }: Props) {
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categories = Array.from(new Set(products.map((product) => product.category).filter(Boolean)));

  async function confirmDelete() {
    if (!deleting || removing) return;
    setRemoving(true);
    setError(null);
    try {
      await api.deleteProduct(deleting.id);
      onDeleted(deleting.id);
      setDeleting(null);
    } catch (deleteError) {
      if (isUnauthorized(deleteError)) onExpired();
      else setError(errorText(deleteError));
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div className="stack">
      <div className="panel">
        <div className="panel-head">
          <h2>
            <Package size={17} /> منتجات المتجر ({products.length})
          </h2>
          <button className="btn btn-gold btn-sm" onClick={() => setEditing("new")}>
            <Plus size={16} /> إضافة منتج
          </button>
        </div>
        <div className="panel-body">
          {error && <div className="form-error">{error}</div>}
          {products.length === 0 ? (
            <div className="empty-store" style={{ border: 0, padding: "34px 12px" }}>
              <Package size={36} />
              <h3>لسه مفيش منتجات</h3>
              <p>ضيف أول منتج بصورة وسعر، وهيبان في المتجر فورًا.</p>
              <button className="btn btn-gold btn-sm" style={{ marginTop: 14 }} onClick={() => setEditing("new")}>
                <Plus size={15} /> ضيف منتج
              </button>
            </div>
          ) : (
            products.map((product) => (
              <div className="admin-product" key={product.id}>
                <div className="thumb">
                  {product.imagePath ? (
                    <img src={imageUrl(product.imagePath)} alt="" loading="lazy" />
                  ) : (
                    product.name.slice(0, 1)
                  )}
                </div>
                <div className="info">
                  <h3>{product.name}</h3>
                  <div className="meta">
                    <span className="p">{money(product.price)}</span>
                    {product.category && <span>{product.category}</span>}
                    <span>تكلفة {money(product.costPrice)}</span>
                    {product.stockQuantity === null ? <span>مخزون غير محدود</span> : <span className={product.stockQuantity <= 3 ? "low-stock" : ""}>{product.stockQuantity === 0 ? "نفد المخزون" : `متاح ${product.stockQuantity}`}</span>}
                    <span className="tags">
                      <span className={`tag ${product.isActive ? "ok" : "off"}`}>
                        {product.isActive ? "منشور" : "مخفي"}
                      </span>
                    </span>
                  </div>
                </div>
                <div className="row-actions">
                  <button className="icon-action" onClick={() => setEditing(product)} aria-label={`تعديل ${product.name}`}>
                    <Pencil size={15} />
                  </button>
                  <button
                    className="icon-action danger"
                    onClick={() => setDeleting(product)}
                    aria-label={`حذف ${product.name}`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {editing && (
        <ProductEditor
          product={editing === "new" ? null : editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSaved={(product) => {
            onSaved(product);
            setEditing(null);
          }}
          onExpired={onExpired}
        />
      )}

      {deleting && (
        <>
          <div className="overlay" onClick={() => !removing && setDeleting(null)} />
          <div className="modal-wrap" style={{ zIndex: 62 }}>
            <div className="modal" style={{ width: "min(420px,100%)" }} role="dialog" aria-modal="true" aria-label="تأكيد حذف منتج">
              <div className="modal-head">
                <h2>حذف المنتج</h2>
                <button className="icon-button" onClick={() => setDeleting(null)} aria-label="إغلاق">
                  <X size={18} />
                </button>
              </div>
              <div className="modal-body">
                <p>
                  متأكد إنك عايز تحذف <b>{deleting.name}</b>؟ الحذف نهائي ومش بيرجع.
                </p>
                {error && <div className="form-error">{error}</div>}
              </div>
              <div className="modal-foot">
                <button className="btn btn-danger btn-block" onClick={confirmDelete} disabled={removing}>
                  {removing ? <Loader2 size={16} className="spin" /> : "احذف نهائي"}
                </button>
                <button className="btn btn-ghost btn-block" onClick={() => setDeleting(null)} disabled={removing}>
                  رجوع
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function ProductEditor({
  product,
  categories,
  onClose,
  onSaved,
  onExpired,
}: {
  product: Product | null;
  categories: string[];
  onClose: () => void;
  onSaved: (product: Product) => void;
  onExpired: () => void;
}) {
  const [name, setName] = useState(product?.name ?? "");
  const [category, setCategory] = useState(product?.category ?? "");
  const [price, setPrice] = useState(product ? String(product.price) : "");
  const [costPrice, setCostPrice] = useState(product ? String(product.costPrice) : "");
  const [stockQuantity, setStockQuantity] = useState(product?.stockQuantity == null ? "" : String(product.stockQuantity));
  const [description, setDescription] = useState(product?.description ?? "");
  const [imagePath, setImagePath] = useState(product?.imagePath ?? "");
  const [isActive, setIsActive] = useState(product?.isActive ?? true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  async function pickFile(file: File | undefined) {
    if (!file || uploading) return;
    setError(null);
    setUploading(true);
    try {
      const path = await uploadProductImage(file);
      setImagePath(path);
    } catch (uploadError) {
      setError(errorText(uploadError));
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving || uploading) return;
    setError(null);
    const parsedPrice = Number(price);
    if (name.trim().length < 2) {
      setError("اسم المنتج حرفين على الأقل.");
      return;
    }
    if (category.trim().length < 2) {
      setError("اكتب تصنيف للمنتج (مثال: عطور، إكسسوارات).");
      return;
    }
    if (!Number.isInteger(parsedPrice) || parsedPrice < 1 || parsedPrice > 1000000) {
      setError("اكتب سعر صحيح بالجنيه (من 1 جنيه).");
      return;
    }
    const parsedCost = Number(costPrice || "0");
    const parsedStock = stockQuantity === "" ? null : Number(stockQuantity);
    if (!Number.isInteger(parsedCost) || parsedCost < 0 || parsedCost > 1000000 || (parsedStock !== null && (!Number.isInteger(parsedStock) || parsedStock < 0 || parsedStock > 1000000))) {
      setError("راجع تكلفة الشراء والكمية المتاحة.");
      return;
    }
    const input: ProductInput = {
      name: name.trim(),
      category: category.trim(),
      price: parsedPrice,
      costPrice: parsedCost,
      stockQuantity: parsedStock,
      description: description.trim(),
      imagePath,
      isActive,
    };
    setSaving(true);
    try {
      const saved = product ? await api.updateProduct(product.id, input) : await api.createProduct(input);
      onSaved(saved);
    } catch (saveError) {
      if (isUnauthorized(saveError)) {
        onExpired();
        return;
      }
      setError(errorText(saveError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="overlay" onClick={() => !saving && onClose()} />
      <div className="modal-wrap">
        <form className="modal" onSubmit={save} role="dialog" aria-modal="true" aria-label="بيانات المنتج">
          <div className="modal-head">
            <h2>{product ? "تعديل المنتج" : "إضافة منتج جديد"}</h2>
            <button type="button" className="icon-button" onClick={onClose} aria-label="إغلاق" disabled={saving}>
              <X size={18} />
            </button>
          </div>

          <div className="modal-body">
            <div className="field">
              <label>صورة المنتج</label>
              <div className="thumb-picker">
                <div className="thumb-preview">
                  {uploading ? (
                    <Loader2 size={22} className="spin" />
                  ) : imagePath ? (
                    <img src={imageUrl(imagePath)} alt="صورة المنتج" />
                  ) : (
                    <ImagePlus size={22} />
                  )}
                </div>
                <div className="stack" style={{ gap: 8 }}>
                  <input
                    ref={fileInput}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    id="product-image"
                    onChange={(event) => pickFile(event.target.files?.[0])}
                  />
                  <label className="btn btn-outline btn-sm" htmlFor="product-image" style={{ cursor: "pointer" }}>
                    <ImagePlus size={15} /> {imagePath ? "غيّر الصورة" : "اختار صورة"}
                  </label>
                  {imagePath && !uploading && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setImagePath("")}>
                      <Trash2 size={14} /> شيل الصورة
                    </button>
                  )}
                  <span className="hint">الصورة بتتصغّر أوتوماتيك قبل الرفع (حد أقصى 3 ميجا).</span>
                </div>
              </div>
            </div>

            <div className="field">
              <label htmlFor="p-name">
                اسم المنتج <span className="req">*</span>
              </label>
              <input
                id="p-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="مثال: عطر شرقي 50 مل"
                maxLength={80}
                required
              />
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="p-category">
                  التصنيف <span className="req">*</span>
                </label>
                <input
                  id="p-category"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  placeholder="مثال: عطور"
                  list="product-categories"
                  maxLength={40}
                  required
                />
                <datalist id="product-categories">
                  {categories.map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </div>
              <div className="field">
                <label htmlFor="p-price">
                  السعر بالجنيه <span className="req">*</span>
                </label>
                <input
                  id="p-price"
                  value={price}
                  onChange={(event) => setPrice(event.target.value.replace(/[^\d]/g, ""))}
                  inputMode="numeric"
                  placeholder="250"
                  required
                />
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="p-cost">تكلفة الشراء بالجنيه</label>
                <input id="p-cost" value={costPrice} onChange={(event) => setCostPrice(event.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" placeholder="0" />
                <span className="hint">تُستخدم لحساب تكلفة البضاعة والربح التقديري.</span>
              </div>
              <div className="field">
                <label htmlFor="p-stock">الكمية المتاحة</label>
                <input id="p-stock" value={stockQuantity} onChange={(event) => setStockQuantity(event.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" placeholder="اتركها فارغة لمخزون غير محدود" />
                <span className="hint">تُحجز مع الطلب وتعود للمخزون عند إلغائه.</span>
              </div>
            </div>

            <div className="field">
              <label htmlFor="p-desc">وصف مختصر</label>
              <textarea
                id="p-desc"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="تفاصيل بسيطة تساعد العميل يختار (المقاس، اللون، المحتوى...)."
                maxLength={600}
              />
            </div>

            <div className="switch-row">
              <div className="text">
                <b>ظاهر في المتجر</b>
                <span>لو قفلته، المنتج يفضل محفوظ بس مش هيظهر للعملاء.</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isActive}
                aria-label="ظاهر في المتجر"
                className="switch"
                onClick={() => setIsActive((value) => !value)}
              />
            </div>

            {error && <div className="form-error">{error}</div>}
          </div>

          <div className="modal-foot">
            <button className="btn btn-gold btn-block" type="submit" disabled={saving || uploading}>
              {saving ? (
                <Loader2 size={17} className="spin" />
              ) : product ? (
                "حفظ التعديلات"
              ) : (
                "أضف المنتج للمتجر"
              )}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
