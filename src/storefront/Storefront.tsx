import { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  Dumbbell,
  Gift,
  Headphones,
  Heart,
  PackageOpen,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Shirt,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sofa,
  Sparkles,
  SprayCan,
  Store,
  Tag,
  Truck,
  UserRound,
  Watch,
  type LucideIcon,
} from "lucide-react";
import accessoriesCategoryImg from "../assets/categories/accessories.jpg";
import beautyCategoryImg from "../assets/categories/beauty.jpg";
import electronicsCategoryImg from "../assets/categories/electronics.jpg";
import fashionCategoryImg from "../assets/categories/fashion.jpg";
import fragranceCategoryImg from "../assets/categories/fragrance.jpg";
import giftsCategoryImg from "../assets/categories/gifts.jpg";
import homeCategoryImg from "../assets/categories/home.jpg";
import sportsCategoryImg from "../assets/categories/sports.jpg";
import heroImg from "../assets/hero-banner.jpg";
import { api, imageUrl } from "../lib/api";
import { errorText } from "../lib/errors";
import { waLink, money } from "../lib/format";
import { loadCart, saveCart } from "../lib/cart";
import { loadFavorites, saveFavorites } from "../lib/favs";
import { Toast, useToast } from "../lib/toast";
import type { CartLine, CreatedOrder, CustomerProfile, Product, StoreData } from "../lib/types";
import CartDrawer from "./CartDrawer";
import FavoritesDrawer from "./FavoritesDrawer";

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  هدايا: Gift,
  "هدايا مميزة": Gift,
  تجميل: Sparkles,
  "مستحضرات تجميل": Sparkles,
  البيت: Sofa,
  المنزل: Sofa,
  "المنزل والديكور": Sofa,
  ملابس: Shirt,
  "الملابس والأزياء": Shirt,
  إلكترونيات: Headphones,
  الإلكترونيات: Headphones,
  عطور: SprayCan,
  العطور: SprayCan,
  إكسسوارات: Watch,
  الإكسسوارات: Watch,
  شنط: ShoppingBag,
  رياضة: Dumbbell,
  "الرياضة واللياقة": Dumbbell,
};

const FEATURED_CATEGORIES: { name: string; aliases: string[]; image: string }[] = [
  { name: "الرياضة واللياقة", aliases: ["الرياضة واللياقة", "رياضة"], image: sportsCategoryImg },
  { name: "الإكسسوارات", aliases: ["الإكسسوارات", "إكسسوارات", "شنط"], image: accessoriesCategoryImg },
  { name: "العطور", aliases: ["العطور", "عطور"], image: fragranceCategoryImg },
  { name: "الإلكترونيات", aliases: ["الإلكترونيات", "إلكترونيات"], image: electronicsCategoryImg },
  { name: "الملابس والأزياء", aliases: ["الملابس والأزياء", "ملابس", "أزياء"], image: fashionCategoryImg },
  { name: "المنزل والديكور", aliases: ["المنزل والديكور", "البيت", "منزل", "ديكور"], image: homeCategoryImg },
  { name: "مستحضرات تجميل", aliases: ["مستحضرات تجميل", "تجميل"], image: beautyCategoryImg },
  { name: "هدايا مميزة", aliases: ["هدايا مميزة", "هدايا"], image: giftsCategoryImg },
];

const HERO_MESSAGES = [
  { title: "مسك", tagline: "أكثر من مجرد متجر.. إنه عالم من الاختيارات المميزة" },
  { title: "اختيارات تليق بك", tagline: "قطع مختارة بعناية لتضيف لمسة مميزة لكل يوم" },
  { title: "هدايا لها معنى", tagline: "اختاري هديتك من مجموعة مسك المميزة" },
  { title: "تسوّقي براحة", tagline: "اطلبي بسهولة، واستلمي لحد باب البيت" },
];

function categoryIcon(name: string): LucideIcon {
  return CATEGORY_ICONS[name] ?? Tag;
}

export default function Storefront() {
  const [data, setData] = useState<StoreData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [favsOpen, setFavsOpen] = useState(false);
  const [favIds, setFavIds] = useState<string[]>(() => loadFavorites());
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("الكل");
  const [heroSlide, setHeroSlide] = useState(0);
  const [customer, setCustomer] = useState<CustomerProfile | null>(null);
  const toast = useToast();

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api
      .getStore(controller.signal)
      .then((store) => {
        setData(store);
        const saved = loadCart();
        const lines: CartLine[] = [];
        for (const line of saved) {
          const product = store.products.find((item) => item.id === line.id);
          if (product && product.isActive) {
            lines.push({ product, qty: Math.min(20, line.qty) });
          }
        }
        setCart(lines);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(errorText(err));
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [reload]);

  useEffect(() => { api.customerSession().then(setCustomer).catch(() => setCustomer(null)); }, []);

  useEffect(() => {
    if (data) saveCart(cart);
  }, [cart, data]);

  useEffect(() => {
    saveFavorites(favIds);
  }, [favIds]);

  useEffect(() => {
    if (!cartOpen && !favsOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [cartOpen, favsOpen]);

  const categories = useMemo(() => {
    const unique = new Set<string>();
    for (const product of data?.products ?? []) {
      if (product.category) unique.add(product.category);
    }
    return ["الكل", ...unique];
  }, [data]);

  const categoryTiles = useMemo(() => {
    const products = data?.products ?? [];
    const featured = FEATURED_CATEGORIES.map(({ name, aliases, image }) => {
      const matchedCategory = categories
        .slice(1)
        .find((item) => aliases.includes(item));
      const withImage = matchedCategory
        ? products.find((product) => product.category === matchedCategory && product.imagePath)
        : null;
      return {
        name,
        category: matchedCategory ?? name,
        imagePath: withImage?.imagePath ?? null,
        imageSrc: image,
      };
    });
    const extra = categories
      .slice(1)
      .filter((item) => !FEATURED_CATEGORIES.some(({ aliases }) => aliases.includes(item)))
      .map((name) => {
        const withImage = products.find((product) => product.category === name && product.imagePath);
        return { name, category: name, imagePath: withImage?.imagePath ?? null, imageSrc: null };
      });
    return [...featured, ...extra];
  }, [categories, data]);

  const visible = useMemo(() => {
    const needle = query.trim();
    return (data?.products ?? []).filter((product) => {
      const inCategory = category === "الكل" || product.category === category;
      const inSearch =
        !needle || `${product.name} ${product.description} ${product.category}`.includes(needle);
      return inCategory && inSearch;
    });
  }, [data, category, query]);

  const favorites = useMemo(
    () => (data?.products ?? []).filter((product) => product.isActive && favIds.includes(product.id)),
    [data, favIds],
  );

  const count = cart.reduce((sum, line) => sum + line.qty, 0);
  const settings = data?.settings;
  const isOpen = settings?.isOpen ?? true;

  function addToCart(product: Product) {
    const existing = cart.find((line) => line.product.id === product.id);
    if (product.stockQuantity === 0 || (product.stockQuantity !== null && (existing?.qty ?? 0) >= product.stockQuantity)) {
      toast.show("الكمية المتاحة من المنتج خلصت.");
      return;
    }
    setCart((previous) => existing
      ? previous.map((line) => line.product.id === product.id ? { ...line, qty: Math.min(20, line.qty + 1) } : line)
      : [...previous, { product, qty: 1 }]);
    toast.show(`اتضاف للسلة: ${product.name}`);
  }

  function toggleFavorite(product: Product) {
    setFavIds((previous) => {
      if (previous.includes(product.id)) {
        return previous.filter((id) => id !== product.id);
      }
      toast.show(`اتضاف للمفضلة: ${product.name}`);
      return [...previous, product.id];
    });
  }

  function setQty(id: string, qty: number) {
    if (qty < 1) return;
    setCart((previous) =>
      previous.map((line) => (line.product.id === id ? { ...line, qty: Math.min(20, line.product.stockQuantity ?? 20, qty) } : line)),
    );
  }

  function removeLine(id: string) {
    setCart((previous) => previous.filter((line) => line.product.id !== id));
  }

  function ordered(_order: CreatedOrder) {
    setCart([]);
  }

  function openCart() {
    setFavsOpen(false);
    setCartOpen(true);
  }

  function openFavorites() {
    setCartOpen(false);
    setFavsOpen(true);
  }

  function pickCategory(name: string) {
    setCategory(name);
    document.getElementById("products")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const deliveryLabel = settings
    ? settings.deliveryFee > 0
      ? `توصيل لكل محافظات مصر بـ ${money(settings.deliveryFee)}`
      : "توصيل مجاني لكل محافظات مصر"
    : "توصيل لكل محافظات مصر";

  return (
    <div className="store">
      <div className="announce">
        <div className="container-x announce-inner">
          <span>
            <Truck size={15} /> شحن سريع لجميع المحافظات
          </span>
          <span>
            <ShieldCheck size={15} /> دفع آمن وموثوق
          </span>
          <span>
            <Headphones size={15} /> دعم على واتساب طول اليوم
          </span>
        </div>
      </div>

      <header className="topbar">
        <div className="container-x topbar-inner">
          <a
            className="brand"
            href="#top"
            onClick={(event) => {
              event.preventDefault();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            <span className="brand-mark" aria-hidden="true">
              <ShoppingBag size={20} />
            </span>
            <span className="brand-text">
              <span className="brand-name">{settings?.name || "مسك"}</span>
              <span className="brand-sub">Musk</span>
            </span>
          </a>

          <nav className="topnav" aria-label="روابط المتجر">
            <a className="is-active" href="#top">
              الرئيسية
            </a>
            <a href="#categories">
              الأقسام <ChevronDown size={14} aria-hidden="true" />
            </a>
            <a href="#products">المنتجات</a>
            <a href="#how">إزاي تطلب</a>
            <a href="#contact">تواصل معنا</a>
          </nav>

          <form
            className="top-search"
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              document
                .getElementById("products")
                ?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          >
            <Search size={18} aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="ابحث عن منتج..."
              type="search"
              aria-label="بحث في المنتجات"
            />
          </form>

          <div className="top-actions">
            <button
              className="icon-button"
              onClick={openFavorites}
              aria-label={`المفضلة، ${favIds.length} قطعة`}
              title="المفضلة"
            >
              <Heart size={20} />
              {favIds.length > 0 && <span className="cart-count">{favIds.length}</span>}
            </button>
            <a className="icon-button" href="#/account" aria-label="حسابي" title="حسابي">
              <UserRound size={20} />
            </a>
            <button
              className="icon-button"
              onClick={openCart}
              aria-label={`السلة، ${count} قطعة`}
              title="السلة"
            >
              <ShoppingCart size={20} />
              <span className="cart-count">{count}</span>
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <img className="hero-img" src={heroImg} alt="" aria-hidden="true" />
          <div className="hero-shade" aria-hidden="true" />
          <div className="container-x hero-inner">
            <div className="hero-copy">
              <span className="hero-mark" aria-hidden="true">
                <ShoppingBag size={26} />
                <Sparkles size={15} />
              </span>
              <h1 className="hero-word">
                {heroSlide === 0 ? settings?.name || HERO_MESSAGES[0].title : HERO_MESSAGES[heroSlide].title}
              </h1>
              <p className="hero-tag">
                {heroSlide === 1 && settings?.tagline
                  ? settings.tagline
                  : HERO_MESSAGES[heroSlide].tagline}
              </p>
              <a className="btn btn-gold hero-btn" href="#products">
                تسوق الآن <ShoppingCart size={18} />
              </a>
            </div>
            <div className="hero-dots" role="group" aria-label="شرائح المتجر">
              {HERO_MESSAGES.map((slide, index) => (
                <button
                  key={slide.title}
                  type="button"
                  className={heroSlide === index ? "is-active" : ""}
                  aria-label={`الشريحة ${index + 1}: ${slide.title}`}
                  aria-pressed={heroSlide === index}
                  onClick={() => setHeroSlide(index)}
                />
              ))}
            </div>
          </div>
        </section>

        {!loading && !error && categoryTiles.length > 0 && (
          <section className="section cats" id="categories">
            <div className="container-x">
              <div className="cats-head">
                <span className="spark" aria-hidden="true">
                  ✦
                </span>
                <h2>تسوق حسب الأقسام</h2>
                <span className="spark" aria-hidden="true">
                  ✦
                </span>
              </div>
              <div className="cat-grid">
                {categoryTiles.map((tile) => {
                  const Icon = categoryIcon(tile.name);
                  return (
                    <button
                      key={tile.name}
                      className="cat-tile"
                      onClick={() => pickCategory(tile.category)}
                      aria-label={`اعرض منتجات ${tile.name}`}
                    >
                      <span className="cat-media">
                        {tile.imagePath ? (
                          <img src={imageUrl(tile.imagePath)} alt="" loading="lazy" />
                        ) : tile.imageSrc ? (
                          <img src={tile.imageSrc} alt="" loading="lazy" />
                        ) : (
                          <Icon size={26} aria-hidden="true" />
                        )}
                      </span>
                      <span className="cat-name">{tile.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        <div className="trust-wrap">
          <div className="container-x">
            <div className="trust">
              <div>
                <Truck size={22} />
                <div>
                  <b>شحن سريع لكل المحافظات</b>
                  <span>{deliveryLabel}</span>
                </div>
              </div>
              <div>
                <RotateCcw size={22} />
                <div>
                  <b>إرجاع واستبدال سهل</b>
                  <span>خلال 14 يوم</span>
                </div>
              </div>
              <div>
                <ShieldCheck size={22} />
                <div>
                  <b>منتجات أصلية</b>
                  <span>بجودة عالية</span>
                </div>
              </div>
              <div>
                <Headphones size={22} />
                <div>
                  <b>دعم فني مميز</b>
                  <span>عبر جميع القنوات</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <section className="section container-x" id="products">
          <div className="section-head">
            <div>
              <span className="eyebrow">المعروض في المتجر</span>
              <h2 className="section-title" style={{ marginTop: 6 }}>
                منتجات {settings?.name || "مسك"}
              </h2>
            </div>
            {!loading && !error && visible.length > 0 && (
              <span className="muted small">{visible.length} منتج معروض</span>
            )}
          </div>

          {!loading && !error && categories.length > 2 && (
            <div className="chips" style={{ marginBottom: 20 }} role="group" aria-label="تصنيفات">
              {categories.map((item) => (
                <button
                  key={item}
                  className="chip"
                  aria-pressed={category === item}
                  onClick={() => setCategory(item)}
                >
                  {item}
                </button>
              ))}
            </div>
          )}

          {loading && (
            <div className="grid-products" aria-busy="true" aria-label="جاري تحميل المنتجات">
              {Array.from({ length: 8 }).map((_, index) => (
                <div className="skeleton skeleton-card" key={index} />
              ))}
            </div>
          )}

          {!loading && error && (
            <div className="empty-store">
              <PackageOpen size={40} />
              <h3>معرفناش نحمّل المتجر</h3>
              <p>{error}</p>
              <button
                className="btn btn-outline btn-sm"
                style={{ marginTop: 14 }}
                onClick={() => setReload((n) => n + 1)}
              >
                جرب تاني
              </button>
            </div>
          )}

          {!loading && !error && visible.length === 0 && (
            <div className="empty-store">
              <Store size={40} />
              {data?.products.length ? (
                <>
                  <h3>مفيش نتايج مطابقة</h3>
                  <p>جرب كلمة تانية أو اختار تصنيف مختلف.</p>
                </>
              ) : (
                <>
                  <h3>المتجر لسه بيتجهّز</h3>
                  <p>أول ما نضيف منتجات هتلاقيها هنا. ارجع لنا قريب.</p>
                </>
              )}
            </div>
          )}

          {!loading && !error && visible.length > 0 && (
            <div className="grid-products">
              {visible.map((product) => {
                const isFav = favIds.includes(product.id);
                return (
                  <article className="product-card" key={product.id}>
                    <div className="product-thumb">
                      <div className="product-fallback" aria-hidden="true">
                        {product.name.slice(0, 1)}
                      </div>
                      {product.imagePath && (
                        <img
                          src={imageUrl(product.imagePath)}
                          alt={product.name}
                          loading="lazy"
                          onError={(event) => {
                            event.currentTarget.style.display = "none";
                          }}
                        />
                      )}
                      <button
                        className="fav-btn"
                        aria-pressed={isFav}
                        aria-label={
                          isFav ? `شيل ${product.name} من المفضلة` : `أضف ${product.name} للمفضلة`
                        }
                        title={isFav ? "شيل من المفضلة" : "أضف للمفضلة"}
                        onClick={() => toggleFavorite(product)}
                      >
                        <Heart size={16} fill={isFav ? "currentColor" : "none"} />
                      </button>
                    </div>
                    <div className="product-body">
                      {product.category && <span className="product-cat">{product.category}</span>}
                      {product.stockQuantity !== null && product.stockQuantity <= 3 && (
                        <span className={`stock-note ${product.stockQuantity === 0 ? "out" : "low"}`}>
                          {product.stockQuantity === 0 ? "نفد المخزون" : `متبقي ${product.stockQuantity} فقط`}
                        </span>
                      )}
                      <h3 className="product-name">{product.name}</h3>
                      {product.description && <p className="product-desc">{product.description}</p>}
                      <div className="product-foot">
                        <span className="price">
                          {money(product.price)}
                          {settings && settings.deliveryFee > 0 && <small>+ توصيل</small>}
                        </span>
                        <button
                          className="add-btn"
                          onClick={() => addToCart(product)}
                          disabled={!isOpen || product.stockQuantity === 0}
                          aria-label={`أضف ${product.name} للسلة`}
                          title={!isOpen ? "المتجر مقفول مؤقتًا" : product.stockQuantity === 0 ? "نفد المخزون" : "أضف للسلة"}
                        >
                          <Plus size={19} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="section how" id="how">
          <div className="container-x">
            <div className="section-head">
              <div>
                <span className="eyebrow">خطوات بسيطة</span>
                <h2 className="section-title" style={{ marginTop: 6 }}>
                  إزاي تطلب من {settings?.name || "مسك"}؟
                </h2>
              </div>
            </div>
            <div className="steps">
              {[
                {
                  title: "اختار منتجاتك",
                  text: "اتفرج على المعروض وضيف اللي يعجبك للسلة.",
                },
                {
                  title: "ابعت بياناتك",
                  text: "اكتب اسمك ورقمك وعنوانك بالتفصيل، ودوس تأكيد الطلب.",
                },
                {
                  title: "استلم وادفع",
                  text: "بنتصل بيك نأكد الطلب، وبعدها بيوصلك وتدفع كاش للمندوب.",
                },
              ].map((step, index) => (
                <div key={step.title} className="step-card">
                  <span className="step-num">{index + 1}</span>
                  <b>{step.title}</b>
                  <span className="small muted">{step.text}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="footer" id="contact">
        <div className="container-x">
          <div className="footer-inner">
            <div>
              <div className="brand" style={{ marginBottom: 12 }}>
                <span className="brand-mark" aria-hidden="true">
                  <ShoppingBag size={20} />
                </span>
                <span className="brand-text">
                  <span className="brand-name">{settings?.name || "مسك"}</span>
                  <span className="brand-sub">Musk</span>
                </span>
              </div>
              <p style={{ maxWidth: "42ch", lineHeight: 1.8 }}>
                متجر أونلاين بيقدم قطع مختارة بعناية، بتوصيل لكل محافظات مصر والدفع عند الاستلام.
              </p>
            </div>
            <div>
              <h4>روابط</h4>
              <ul>
                <li>
                  <a href="#products">المنتجات</a>
                </li>
                <li>
                  <a href="#how">إزاي تطلب</a>
                </li>
                <li>
                  <a href="#/admin">لوحة التحكم</a>
                </li>
              </ul>
            </div>
            <div>
              <h4>التواصل</h4>
              <ul>
                {settings?.whatsapp ? (
                  <li>
                    <a href={waLink(settings.whatsapp)} target="_blank" rel="noreferrer">
                      واتساب: {settings.whatsapp}
                    </a>
                  </li>
                ) : (
                  <li>اترك رقمك في الطلب وهنكلمك فورًا.</li>
                )}
                <li>
                  <a href="#products">
                    <Phone size={13} style={{ display: "inline", verticalAlign: "-2px" }} /> الطلبات
                    أونلاين طول اليوم
                  </a>
                </li>
              </ul>
            </div>
          </div>
          <div className="footer-bottom">
            <span>
              © {new Date().getFullYear()} {settings?.name || "مسك"} — كل الحقوق محفوظة.
            </span>
            <span>الأسعار بالجنيه المصري · الدفع عند الاستلام</span>
          </div>
        </div>
      </footer>

      {settings && (
        <CartDrawer
          open={cartOpen}
          settings={settings}
          cart={cart}
          onClose={() => setCartOpen(false)}
          onQty={setQty}
          onRemove={removeLine}
          onOrdered={ordered}
          customer={customer}
        />
      )}
      <FavoritesDrawer
        open={favsOpen}
        favorites={favorites}
        onClose={() => setFavsOpen(false)}
        onRemove={(id) => setFavIds((previous) => previous.filter((item) => item !== id))}
        onAdd={addToCart}
      />
      {!cartOpen && !favsOpen && <Toast text={toast.text} />}
    </div>
  );
}
