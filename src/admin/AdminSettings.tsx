import { useState } from "react";
import { Check, Copy, Loader2, Lock, Save, Share2, SlidersHorizontal } from "lucide-react";
import { api } from "../lib/api";
import { errorText, isUnauthorized } from "../lib/errors";
import type { StoreSettings } from "../lib/types";

type Props = {
  settings: StoreSettings;
  storeName: string;
  onSaved: (settings: StoreSettings) => void;
  onExpired: () => void;
};

export default function AdminSettings({ settings, storeName, onSaved, onExpired }: Props) {
  const [name, setName] = useState(settings.name);
  const [tagline, setTagline] = useState(settings.tagline);
  const [deliveryFee, setDeliveryFee] = useState(String(settings.deliveryFee));
  const [whatsapp, setWhatsapp] = useState(settings.whatsapp);
  const [isOpen, setIsOpen] = useState(settings.isOpen);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [changing, setChanging] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordDone, setPasswordDone] = useState(false);

  const [copied, setCopied] = useState(false);
  const siteUrl = typeof window !== "undefined" ? window.location.origin : "";

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    setError(null);
    setSaved(false);
    const fee = Number(deliveryFee || "0");
    if (name.trim().length < 1) {
      setError("اكتب اسم المتجر.");
      return;
    }
    if (!Number.isInteger(fee) || fee < 0 || fee > 500) {
      setError("سعر التوصيل لازم يكون رقم من 0 لـ 500 جنيه.");
      return;
    }
    const digits = whatsapp.replace(/[^\d]/g, "");
    if (digits && (digits.length < 10 || digits.length > 15)) {
      setError("رقم الواتساب غير صحيح.");
      return;
    }
    setSaving(true);
    try {
      const result = await api.saveSettings({
        name: name.trim(),
        tagline: tagline.trim(),
        deliveryFee: fee,
        whatsapp: digits,
        isOpen,
      });
      onSaved(result);
      setSaved(true);
    } catch (saveError) {
      if (isUnauthorized(saveError)) onExpired();
      else setError(errorText(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(event: React.FormEvent) {
    event.preventDefault();
    if (changing) return;
    setPasswordError(null);
    setPasswordDone(false);
    if (currentPassword.length < 1) {
      setPasswordError("اكتب كلمة المرور الحالية.");
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError("كلمة المرور الجديدة 8 حروف أو أرقام على الأقل.");
      return;
    }
    if (newPassword !== confirm) {
      setPasswordError("كلمتا المرور الجديدتين مش متطابقتين.");
      return;
    }
    setChanging(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirm("");
      setPasswordDone(true);
    } catch (changeError) {
      if (isUnauthorized(changeError)) {
        onExpired();
        return;
      }
      setPasswordError(errorText(changeError));
    } finally {
      setChanging(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(siteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="panel">
        <div className="panel-head">
          <h2>
            <SlidersHorizontal size={17} /> إعدادات المتجر
          </h2>
        </div>
        <form className="panel-body" onSubmit={save}>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="s-name">اسم المتجر</label>
              <input id="s-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={40} required />
            </div>
            <div className="field">
              <label htmlFor="s-fee">سعر التوصيل (جنيه)</label>
              <input
                id="s-fee"
                value={deliveryFee}
                onChange={(event) => setDeliveryFee(event.target.value.replace(/[^\d]/g, ""))}
                inputMode="numeric"
                placeholder="50"
              />
              <span className="hint">اكتب 0 لو التوصيل مجاني.</span>
            </div>
          </div>
          <div className="field">
            <label htmlFor="s-tagline">جملة قصيرة تحت اسم المتجر</label>
            <input
              id="s-tagline"
              value={tagline}
              onChange={(event) => setTagline(event.target.value)}
              maxLength={140}
              placeholder="قطع مختارة بعناية وتوصيل لكل محافظات مصر"
            />
          </div>
          <div className="field">
            <label htmlFor="s-wa">رقم واتساب للتواصل (اختياري)</label>
            <input
              id="s-wa"
              value={whatsapp}
              onChange={(event) => setWhatsapp(event.target.value.replace(/[^\d+ ]/g, ""))}
              placeholder="01012345678"
              dir="ltr"
              style={{ textAlign: "right" }}
              inputMode="tel"
            />
            <span className="hint">هيظهر في فوتر المتجر وفي صفحة الطلبات.</span>
          </div>

          <div className="switch-row">
            <div className="text">
              <b>المتجر مفتوح لاستقبال الطلبات</b>
              <span>لو قفلته، العملاء يقدروا يتفرجوا بس مش يطلبوا.</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isOpen}
              aria-label="المتجر مفتوح"
              className="switch"
              onClick={() => setIsOpen((value) => !value)}
            />
          </div>

          {error && <div className="form-error">{error}</div>}
          {saved && (
            <div className="form-note" style={{ color: "var(--ok)" }}>
              <Check size={13} style={{ display: "inline", verticalAlign: "-2px" }} /> الإعدادات اتحفظت.
            </div>
          )}
          <div>
            <button className="btn btn-gold" type="submit" disabled={saving}>
              {saving ? <Loader2 size={16} className="spin" /> : <Save size={16} />} حفظ الإعدادات
            </button>
          </div>
        </form>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>
            <Share2 size={17} /> لينك المتجر
          </h2>
        </div>
        <div className="panel-body">
          <p className="muted small" style={{ margin: 0 }}>
            ابعت اللينك ده لأي حد في مصر يطلب منه. الطلبات بتوصلك في تبويب «الطلبات».
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <code
              style={{
                flex: "1 1 240px",
                padding: "10px 13px",
                borderRadius: 10,
                border: "1px solid var(--line)",
                background: "var(--panel-2)",
                direction: "ltr",
                textAlign: "left",
                fontSize: "0.85rem",
                overflowWrap: "anywhere",
              }}
            >
              {siteUrl}
            </code>
            <button className="btn btn-outline btn-sm" onClick={copyLink} type="button">
              {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? "اتنسخ" : "انسخ اللينك"}
            </button>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>
            <Lock size={17} /> كلمة المرور
          </h2>
        </div>
        <form className="panel-body" onSubmit={changePassword}>
          <p className="muted small" style={{ margin: 0 }}>
            غيّر كلمة مرور لوحة تحكم {storeName} كل فترة عشان تفضل آمنة.
          </p>
          <div className="field">
            <label htmlFor="pw-current">كلمة المرور الحالية</label>
            <input
              id="pw-current"
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </div>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="pw-new">كلمة المرور الجديدة</label>
              <input
                id="pw-new"
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                autoComplete="new-password"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="pw-confirm">تأكيد الجديدة</label>
              <input
                id="pw-confirm"
                type="password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                autoComplete="new-password"
                required
              />
            </div>
          </div>
          {passwordError && <div className="form-error">{passwordError}</div>}
          {passwordDone && (
            <div className="form-note" style={{ color: "var(--ok)" }}>
              <Check size={13} style={{ display: "inline", verticalAlign: "-2px" }} /> كلمة المرور اتغيرت.
            </div>
          )}
          <div>
            <button className="btn btn-outline" type="submit" disabled={changing}>
              {changing ? <Loader2 size={16} className="spin" /> : <Lock size={16} />} تغيير كلمة المرور
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
