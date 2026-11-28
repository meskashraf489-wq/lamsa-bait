import { useEffect, useState } from "react";
import { ArrowRight, LogOut, Package, UserRound } from "lucide-react";
import { api } from "../lib/api";
import { errorText } from "../lib/errors";
import { money } from "../lib/format";
import type { CustomerProfile } from "../lib/types";

type CustomerOrder = { id: string; order_number?: number; created_at?: string; status?: string; total?: number };

export default function Account() {
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");

  async function loadAccount() {
    setLoading(true);
    try {
      const current = await api.customerSession();
      setProfile(current);
      if (current) {
        setName(current.name); setEmail(current.email); setPhone(current.phone); setAddress(current.address);
        setOrders(await api.customerOrders());
      }
    } catch (err) { setError(errorText(err)); }
    finally { setLoading(false); }
  }

  useEffect(() => { void loadAccount(); }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError(""); setNotice(""); setBusy(true);
    try {
      if (mode === "register") await api.registerCustomer({ name, email, password, phone, address });
      else await api.loginCustomer(email, password);
      setPassword(""); await loadAccount();
    } catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault(); setError(""); setNotice(""); setBusy(true);
    try { const updated = await api.updateCustomer({ name, phone, address }); setProfile(updated); setNotice("تم حفظ بيانات حسابك."); }
    catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }

  async function logout() { await api.logout(); setProfile(null); setOrders([]); setMode("login"); }

  return <main className="account-page" dir="rtl">
    <a className="account-back" href="#/"><ArrowRight size={17}/> الرجوع للمتجر</a>
    <section className="account-card">
      <a className="brand account-brand" href="#/"><span className="brand-mark"><UserRound size={20}/></span><span className="brand-text"><span className="brand-name">مسك</span><span className="brand-sub">حساب العميل</span></span></a>
      {loading ? <p className="muted">بنحمّل حسابك...</p> : profile ? <>
        <h1>أهلاً {profile.name.split(" ")[0]}</h1><p className="muted">بياناتك وعناوينك وطلباتك في مكان واحد.</p>
        <form className="account-form" onSubmit={save}>
          <div className="field"><label htmlFor="account-name">الاسم</label><input id="account-name" value={name} onChange={e=>setName(e.target.value)} required minLength={2} maxLength={60}/></div>
          <div className="field"><label htmlFor="account-email">البريد الإلكتروني</label><input id="account-email" value={profile.email} readOnly dir="ltr"/></div>
          <div className="field"><label htmlFor="account-phone">رقم الموبايل</label><input id="account-phone" value={phone} onChange={e=>setPhone(e.target.value)} inputMode="tel" required dir="ltr"/></div>
          <div className="field"><label htmlFor="account-address">عنوان التوصيل</label><textarea id="account-address" value={address} onChange={e=>setAddress(e.target.value)} required minLength={8} maxLength={300}/></div>
          {error && <div className="form-error">{error}</div>}{notice && <div className="account-notice">{notice}</div>}
          <button className="btn btn-gold btn-block" disabled={busy}>{busy ? "بنحفظ..." : "حفظ البيانات"}</button>
        </form>
        <div className="account-orders"><h2><Package size={19}/> طلباتي</h2>{orders.length ? orders.map(order=><div className="account-order" key={order.id}><span>طلب #{order.order_number || order.id.slice(0,7)}</span><span>{order.status || "جديد"}</span><b>{money(Number(order.total)||0)}</b></div>) : <p className="muted">لسه مفيش طلبات مرتبطة بحسابك.</p>}</div>
        <button className="btn btn-outline btn-block account-logout" onClick={logout}><LogOut size={16}/> تسجيل الخروج</button>
      </> : <>
        <h1>{mode === "login" ? "سجّل دخولك" : "حساب جديد"}</h1><p className="muted">{mode === "login" ? "تابع طلباتك واحفظ بيانات التوصيل." : "أنشئ حسابك لتسهيل الطلبات القادمة."}</p>
        <form className="account-form" onSubmit={submit}>
          {mode === "register" && <div className="field"><label htmlFor="register-name">الاسم الكامل</label><input id="register-name" autoComplete="name" value={name} onChange={e=>setName(e.target.value)} required minLength={2} maxLength={60}/></div>}
          <div className="field"><label htmlFor="register-email">البريد الإلكتروني</label><input id="register-email" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required dir="ltr"/></div>
          <div className="field"><label htmlFor="register-password">كلمة المرور</label><input id="register-password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={e=>setPassword(e.target.value)} required minLength={8}/><span className="hint">8 أحرف أو أرقام على الأقل.</span></div>
          {mode === "register" && <><div className="field"><label htmlFor="register-phone">رقم الموبايل</label><input id="register-phone" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="01012345678" inputMode="tel" autoComplete="tel" required dir="ltr"/></div><div className="field"><label htmlFor="register-address">عنوان التوصيل</label><textarea id="register-address" value={address} onChange={e=>setAddress(e.target.value)} placeholder="المحافظة، المدينة، الشارع، رقم العمارة" autoComplete="street-address" required minLength={8} maxLength={300}/></div></>}
          {error && <div className="form-error">{error}</div>}
          <button className="btn btn-gold btn-block" disabled={busy}>{busy ? "لحظة واحدة..." : mode === "login" ? "دخول" : "إنشاء الحساب"}</button>
        </form>
        <button className="account-switch" onClick={()=>{setError("");setMode(mode === "login" ? "register" : "login")}}>{mode === "login" ? "لسه معندكش حساب؟ إنشاء حساب جديد" : "عندك حساب؟ سجّل دخولك"}</button>
      </>}
    </section>
  </main>;
}
