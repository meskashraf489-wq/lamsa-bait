import { useEffect, useState } from "react";
import { Loader2, Lock, Store } from "lucide-react";
import { api, getToken, setToken } from "../lib/api";
import { errorText, isUnauthorized } from "../lib/errors";
import AdminDashboard from "./Dashboard";

type Phase = "loading" | "auth" | "ready" | "error";

export default function AdminApp() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [initialized, setInitialized] = useState(false);
  const [storeName, setStoreName] = useState("مسك");
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const status = await api.adminStatus();
        if (!alive) return;
        setInitialized(status.initialized);
        setStoreName(status.storeName || "مسك");
        if (status.initialized && getToken()) {
          try {
            await api.session();
            if (alive) setPhase("ready");
            return;
          } catch (sessionError) {
            if (isUnauthorized(sessionError)) setToken(null);
            else throw sessionError;
          }
        }
        if (alive) setPhase("auth");
      } catch (loadError) {
        if (!alive) return;
        setError(errorText(loadError));
        setPhase("error");
      }
    })();
    return () => {
      alive = false;
    };
  }, [attempt]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [phase]);

  function handleAuthed(token: string) {
    setToken(token);
    setInitialized(true);
    setPhase("ready");
  }

  function handleExpired() {
    setToken(null);
    setInitialized(true);
    setPhase("auth");
  }

  async function logout() {
    const token = getToken();
    setToken(null);
    setInitialized(true);
    setPhase("auth");
    if (token) api.logout().catch(() => {});
  }

  if (phase === "loading") {
    return (
      <div className="login-wrap">
        <div className="center-pad">
          <Loader2 size={30} className="spin" />
          <span>بنجهّز لوحة التحكم...</span>
        </div>
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className="login-wrap">
        <div className="login-card">
          <Brand name={storeName} />
          <h1>تعذّر فتح لوحة التحكم</h1>
          <div className="form-error">{error}</div>
          <button className="btn btn-gold btn-block" onClick={() => setAttempt((n) => n + 1)}>
            جرب تاني
          </button>
          <a className="btn btn-ghost btn-block" href="#/">
            رجوع للمتجر
          </a>
        </div>
      </div>
    );
  }

  if (phase === "auth") {
    return (
      <AuthScreen
        mode={initialized ? "login" : "setup"}
        storeName={storeName}
        onAuthed={handleAuthed}
      />
    );
  }

  return <AdminDashboard storeName={storeName} onLogout={logout} onExpired={handleExpired} />;
}

function Brand({ name }: { name: string }) {
  return (
    <div className="brand">
      <span className="brand-mark" aria-hidden="true">
        م
      </span>
      <span className="brand-name">{name}</span>
    </div>
  );
}

function AuthScreen({
  mode,
  storeName,
  onAuthed,
}: {
  mode: "setup" | "login";
  storeName: string;
  onAuthed: (token: string) => void;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (username.trim().length < 3) {
      setError("اسم المستخدم 3 حروف على الأقل.");
      return;
    }
    if (password.length < 8) {
      setError("كلمة المرور 8 حروف أو أرقام على الأقل.");
      return;
    }
    if (mode === "setup" && password !== confirm) {
      setError("كلمتا المرور مش متطابقتين.");
      return;
    }
    setBusy(true);
    try {
      const result =
        mode === "setup"
          ? await api.setup(username.trim(), password)
          : await api.login(username.trim(), password);
      onAuthed(result.token);
    } catch (submitError) {
      setError(errorText(submitError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <Brand name={storeName} />
        <h1>{mode === "setup" ? "إعداد لوحة التحكم" : "دخول لوحة التحكم"}</h1>
        <p className="sub">
          {mode === "setup"
            ? "اختار بيانات الدخول بتاعتك أنت بس. هتستخدمها تدير المنتجات والطلبات."
            : "ادخل ببيانات المدير اللي سجلتها."}
        </p>

        <div className="field">
          <label htmlFor="admin-user">اسم المستخدم</label>
          <input
            id="admin-user"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="username"
            dir="ltr"
            style={{ textAlign: "right" }}
            placeholder="مثال: misk_admin"
            required
          />
        </div>
        <div className="field">
          <label htmlFor="admin-pass">كلمة المرور</label>
          <input
            id="admin-pass"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={mode === "setup" ? "new-password" : "current-password"}
            placeholder="••••••••"
            required
          />
        </div>
        {mode === "setup" && (
          <div className="field">
            <label htmlFor="admin-confirm">تأكيد كلمة المرور</label>
            <input
              id="admin-confirm"
              type="password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              autoComplete="new-password"
              placeholder="••••••••"
              required
            />
          </div>
        )}

        {error && <div className="form-error">{error}</div>}
        {mode === "setup" && (
          <div className="form-note">
            <Lock size={13} style={{ display: "inline", verticalAlign: "-2px" }} /> اختار كلمة مرور قوية
            ومتشاركهاش مع حد — لو نسيتها هتحتاج إعادة ضبط من مسؤول الموقع.
          </div>
        )}

        <button className="btn btn-gold btn-block" type="submit" disabled={busy}>
          {busy ? <Loader2 size={17} className="spin" /> : mode === "setup" ? "إنشاء الحساب" : "دخول"}
        </button>
        <a className="btn btn-ghost btn-block" href="#/">
          <Store size={16} /> رجوع للمتجر
        </a>
      </form>
    </div>
  );
}
