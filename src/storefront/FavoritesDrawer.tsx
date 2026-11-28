import { useEffect } from "react";
import { Heart, Plus, Trash2, X } from "lucide-react";
import { imageUrl } from "../lib/api";
import { money } from "../lib/format";
import type { Product } from "../lib/types";

type Props = {
  open: boolean;
  favorites: Product[];
  onClose: () => void;
  onRemove: (id: string) => void;
  onAdd: (product: Product) => void;
};

export default function FavoritesDrawer({ open, favorites, onClose, onRemove, onAdd }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="المفضلة">
        <div className="drawer-head">
          <h2>المفضلة</h2>
          <button className="icon-button" onClick={onClose} aria-label="إغلاق">
            <X size={18} />
          </button>
        </div>

        <div className="drawer-body">
          {favorites.length === 0 ? (
            <div className="favorites-empty">
              <Heart size={34} />
              <b>المفضلة لسه فاضية</b>
              <p>دوس على القلب في أي منتج يعجبك، وهتلاقيه هنا في أي وقت.</p>
            </div>
          ) : (
            favorites.map((product) => (
              <div className="cart-item" key={product.id}>
                <div className="cart-item-thumb">
                  {product.imagePath ? (
                    <img src={imageUrl(product.imagePath)} alt="" loading="lazy" />
                  ) : (
                    product.name.slice(0, 1)
                  )}
                </div>
                <div>
                  <div className="cart-item-name">{product.name}</div>
                  <div className="cart-item-price">{money(product.price)}</div>
                  <button
                    className="btn btn-gold btn-sm"
                    style={{ marginTop: 8, paddingInline: 14 }}
                    onClick={() => onAdd(product)}
                  >
                    <Plus size={15} /> أضف للسلة
                  </button>
                </div>
                <button
                  className="icon-action danger"
                  onClick={() => onRemove(product.id)}
                  aria-label={`إزالة ${product.name} من المفضلة`}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))
          )}
        </div>

        {favorites.length > 0 && (
          <div className="drawer-foot">
            <div className="cod-note">
              <Heart size={16} />
              <span>المفضلة محفوظة على جهازك، ترجع لها في أي وقت.</span>
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
