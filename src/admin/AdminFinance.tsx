import { useEffect, useMemo, useState } from "react";
import { Calculator, Loader2, Package, Plus, Receipt, Trash2, TrendingDown, TrendingUp } from "lucide-react";
import { api } from "../lib/api";
import { errorText, isUnauthorized } from "../lib/errors";
import { dateTime, money } from "../lib/format";
import type { AdminOrder, Expense } from "../lib/types";

type Range = "7" | "30" | "all";

export default function AdminFinance({ orders, onExpired }: { orders: AdminOrder[]; onExpired: () => void }) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [range, setRange] = useState<Range>("30");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.listExpenses().then((rows) => { if (active) setExpenses(rows); }).catch((loadError) => {
      if (!active) return;
      if (isUnauthorized(loadError)) onExpired();
      else setError(errorText(loadError));
    });
    return () => { active = false; };
  }, [onExpired]);

  const start = range === "all" ? 0 : Date.now() - Number(range) * 86400000;
  const delivered = useMemo(() => orders.filter((order) => order.status === "delivered" && Date.parse(order.createdAt) >= start), [orders, start]);
  const shownExpenses = useMemo(() => expenses.filter((expense) => Date.parse(expense.createdAt) >= start), [expenses, start]);
  const income = delivered.reduce((sum, order) => sum + order.total, 0);
  const costOfGoods = delivered.reduce((sum, order) => sum + order.items.reduce((itemsTotal, item) => itemsTotal + (Number(item.unitCost) || 0) * item.qty, 0), 0);
  const legacyCount = delivered.filter((order) => order.items.some((item) => item.unitCost == null)).length;
  const costs = shownExpenses.reduce((sum, expense) => sum + expense.amount, 0);

  async function addExpense(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(null);
    try {
      const expense = await api.addExpense({ description: description.trim(), amount: Number(amount) });
      setExpenses((rows) => [expense, ...rows]); setDescription(""); setAmount("");
    } catch (saveError) {
      if (isUnauthorized(saveError)) onExpired(); else setError(errorText(saveError));
    } finally { setBusy(false); }
  }

  async function removeExpense(expense: Expense) {
    if (!window.confirm(`حذف مصروف «${expense.description}»؟`)) return;
    setError(null);
    try {
      await api.deleteExpense(expense.id);
      setExpenses((rows) => rows.filter((row) => row.id !== expense.id));
    } catch (deleteError) {
      if (isUnauthorized(deleteError)) onExpired(); else setError(errorText(deleteError));
    }
  }

  return <div className="stack">
    <div className="finance-head">
      <div><h2><Calculator size={18} /> الحسابات</h2><p>الإيرادات من الطلبات المسلّمة، والمصروفات اللي تسجلها هنا.</p></div>
      <div className="chips" role="group" aria-label="الفترة الحسابية">
        {[{ id: "7", label: "آخر ٧ أيام" }, { id: "30", label: "آخر ٣٠ يوم" }, { id: "all", label: "كل الفترات" }].map((item) =>
          <button key={item.id} className="chip" aria-pressed={range === item.id} onClick={() => setRange(item.id as Range)}>{item.label}</button>)}
      </div>
    </div>
    <div className="finance-summary">
      <article className="stat-card"><span className="label"><TrendingUp size={14} /> الإيرادات المستلمة</span><span className="value gold">{money(income)}</span><span className="sub">{delivered.length} طلبًا مسلّمًا</span></article>
      <article className="stat-card"><span className="label"><Package size={14} /> تكلفة البضاعة</span><span className="value">{money(costOfGoods)}</span><span className="sub">حسب تكلفة المنتج وقت الطلب</span></article>
      <article className="stat-card"><span className="label"><TrendingDown size={14} /> المصروفات المسجلة</span><span className="value">{money(costs)}</span><span className="sub">{shownExpenses.length} مصروف</span></article>
      <article className="stat-card"><span className="label"><Receipt size={14} /> صافي الربح التقديري</span><span className="value">{money(income - costOfGoods - costs)}</span><span className="sub">الإيرادات − تكلفة البضاعة − المصروفات</span></article>
    </div>
    {legacyCount > 0 && <div className="form-note">{legacyCount} طلبًا سابقًا لا يحتوي تكلفة شراء وقت إنشائه، لذلك ربح الفترة تقديري ولا يشمل تكلفتها.</div>}
    <div className="panel">
      <div className="panel-head"><h2><Plus size={17} /> تسجيل مصروف</h2></div>
      <form className="panel-body expense-form" onSubmit={addExpense}>
        <div className="field"><label htmlFor="expense-description">البيان</label><input id="expense-description" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="مثال: شحن أو تغليف" minLength={2} maxLength={120} required /></div>
        <div className="field"><label htmlFor="expense-amount">المبلغ بالجنيه</label><input id="expense-amount" inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value.replace(/[^\d]/g, ""))} min="1" max="10000000" placeholder="250" required /></div>
        <button className="btn btn-gold" disabled={busy}>{busy ? <Loader2 size={16} className="spin" /> : <Plus size={16} />} إضافة</button>
        {error && <div className="form-error">{error}</div>}
      </form>
    </div>
    <div className="panel">
      <div className="panel-head"><h2><Receipt size={17} /> سجل المصروفات</h2><span className="muted small">{shownExpenses.length} مصروف</span></div>
      <div className="panel-body">
        {shownExpenses.length ? shownExpenses.map((expense) => <div className="expense-row" key={expense.id}><div><b>{expense.description}</b><span>{dateTime(expense.createdAt)}</span></div><strong>{money(expense.amount)}</strong><button className="icon-action danger" onClick={() => removeExpense(expense)} aria-label={`حذف مصروف ${expense.description}`}><Trash2 size={15} /></button></div>) : <p className="muted small">مفيش مصروفات مسجلة في الفترة دي.</p>}
      </div>
    </div>
  </div>;
}
