import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { formatINR } from "../balances.js";
import { api } from "../services/api.js";
import { CATEGORIES, categoryOf } from "../constants.js";
import SkeletonDashboard from "../components/Skeleton.jsx";

const Charts = lazy(() => import("../components/Charts.jsx"));

// Group workspace: stats, charts, expense CRUD with search/filter/sort,
// settle-up with mark-as-paid + history, activity feed, CSV export.
export default function GroupScreen({ group, user, onBack }) {
  const members = group.members;
  const [expenses, setExpenses] = useState([]);
  const [settlements, setSettlements] = useState(null);
  const [history, setHistory] = useState([]);
  const [activity, setActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  // Expense form state
  const [editingId, setEditingId] = useState(null);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [paidBy, setPaidBy] = useState(members[0] || "");
  const [category, setCategory] = useState("food");
  const [notes, setNotes] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [splitType, setSplitType] = useState("equal");
  const [sharedBy, setSharedBy] = useState(members);
  const [splitValues, setSplitValues] = useState({});

  // Search / filter / sort state
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterMember, setFilterMember] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sort, setSort] = useState("newest");

  const refresh = useCallback(async () => {
    const [exp, settle, hist, act] = await Promise.all([
      api.listExpenses(group.id),
      api.getSettlements(group.id),
      api.settlementHistory(group.id),
      api.activity(group.id),
    ]);
    setExpenses(exp);
    setSettlements(settle);
    setHistory(hist);
    setActivity(act);
  }, [group.id]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await refresh();
      } catch (err) {
        if (!cancelled) setNotice(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  const stats = useMemo(() => {
    const total = expenses.reduce((sum, x) => sum + x.amount, 0);
    const paidByMember = members.map((name) => ({
      name,
      paid: expenses.filter((x) => x.paidBy === name).reduce((s, x) => s + x.amount, 0),
    }));
    const topSpender = [...paidByMember].sort((a, b) => b.paid - a.paid)[0];
    const myBalance = settlements?.balances.find(
      (b) => b.name.toLowerCase() === (user.name || "").toLowerCase()
    );
    const byCategory = CATEGORIES.map((c) => ({
      name: c.label,
      value: expenses.filter((x) => x.category === c.id).reduce((s, x) => s + x.amount, 0),
      color: c.color,
    })).filter((c) => c.value > 0);
    const byMonth = Object.entries(
      expenses.reduce((acc, x) => {
        const d = new Date(x.date);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        if (!acc[key]) {
          acc[key] = {
            month: d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" }),
            total: 0,
          };
        }
        acc[key].total += x.amount;
        return acc;
      }, {})
    )
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, value]) => value);
    return { total, paidByMember, topSpender, myBalance, byCategory, byMonth };
  }, [expenses, members, settlements, user.name]);

  const visibleExpenses = useMemo(() => {
    let list = expenses.filter((x) => {
      if (search && !`${x.description} ${x.notes}`.toLowerCase().includes(search.toLowerCase()))
        return false;
      if (filterCategory !== "all" && x.category !== filterCategory) return false;
      if (filterMember !== "all" && x.paidBy !== filterMember) return false;
      const day = new Date(x.date).toISOString().slice(0, 10);
      if (fromDate && day < fromDate) return false;
      if (toDate && day > toDate) return false;
      return true;
    });
    const by = {
      newest: (a, b) => new Date(b.date) - new Date(a.date),
      oldest: (a, b) => new Date(a.date) - new Date(b.date),
      highest: (a, b) => b.amount - a.amount,
      lowest: (a, b) => a.amount - b.amount,
    };
    return [...list].sort(by[sort]);
  }, [expenses, search, filterCategory, filterMember, fromDate, toDate, sort]);

  const splitSum = members.reduce((sum, m) => sum + (Number(splitValues[m]) || 0), 0);
  const splitHint =
    splitType === "percentage"
      ? `Percentages add up to ${splitSum}% (must be 100%)`
      : splitType === "exact"
        ? `Exact amounts add up to ${formatINR(splitSum)} (must equal the expense amount)`
        : splitType === "shares"
          ? "Each person pays in proportion to their shares (e.g. 2 : 1)"
          : "";

  function resetForm() {
    setEditingId(null);
    setDescription("");
    setAmount("");
    setPaidBy(members[0] || "");
    setCategory("food");
    setNotes("");
    setDate(new Date().toISOString().slice(0, 10));
    setSplitType("equal");
    setSharedBy(members);
    setSplitValues({});
  }

  function startEdit(x) {
    setEditingId(x.id);
    setDescription(x.description);
    setAmount(String(x.amount));
    setPaidBy(x.paidBy);
    setCategory(x.category);
    setNotes(x.notes || "");
    setDate(new Date(x.date).toISOString().slice(0, 10));
    setSplitType(x.splitType || "equal");
    setSharedBy(x.sharedBy?.length ? x.sharedBy : members);
    setSplitValues(
      Object.fromEntries((x.splitDetails || []).map((d) => [d.name, String(d.value)]))
    );
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveExpense(e) {
    e.preventDefault();
    if (!description.trim()) return setNotice("Add a short description, e.g. Dinner.");
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) return setNotice("Amount must be more than 0.");
    if (!paidBy) return setNotice("Choose who paid.");

    const payload = {
      description: description.trim(),
      amount: value,
      paidBy,
      category,
      notes: notes.trim(),
      date,
      splitType,
    };
    if (splitType === "equal") {
      if (sharedBy.length === 0)
        return setNotice("Tick at least one person sharing this expense.");
      payload.sharedBy = sharedBy;
    } else {
      const details = members
        .map((name) => ({ name, value: Number(splitValues[name]) || 0 }))
        .filter((d) => d.value > 0);
      if (details.length === 0) return setNotice("Give at least one person a share.");
      if (splitType === "percentage" && Math.abs(splitSum - 100) > 0.01)
        return setNotice(`Percentages must add up to 100 (now ${splitSum}).`);
      if (splitType === "exact" && Math.abs(splitSum - value) > 0.01)
        return setNotice(`Exact amounts must add up to ${formatINR(value)} (now ${formatINR(splitSum)}).`);
      payload.splitDetails = details;
    }

    try {
      if (editingId) await api.updateExpense(group.id, editingId, payload);
      else await api.addExpense(group.id, payload);
      resetForm();
      setNotice("");
      await refresh();
    } catch (err) {
      setNotice(err.message);
    }
  }

  async function deleteExpense(id) {
    try {
      await api.removeExpense(group.id, id);
      if (editingId === id) resetForm();
      await refresh();
    } catch (err) {
      setNotice(err.message);
    }
  }

  async function markPaid(payment) {
    try {
      await api.markSettlementPaid(group.id, payment);
      await refresh();
    } catch (err) {
      setNotice(err.message);
    }
  }

  async function exportCsv() {
    try {
      await api.exportCsv(group.id, group.name);
    } catch (err) {
      setNotice(err.message);
    }
  }

  if (loading) return <SkeletonDashboard />;

  return (
    <>
      <header className="page-head">
        <div>
          <button className="link" onClick={onBack}>← All groups</button>
          <h1>{group.name}</h1>
          <ul className="chips">
            {members.map((m) => (
              <li key={m}><span className="avatar sm">{m.slice(0, 1).toUpperCase()}</span>{m}</li>
            ))}
          </ul>
        </div>
        <div className="row wrap">
          <button className="ghost" onClick={exportCsv}>⬇️ Export CSV</button>
          <button className="ghost" onClick={() => window.print()}>🖨️ Print / PDF</button>
        </div>
      </header>

      {notice && <p className="banner error">{notice}</p>}

      <section className="stat-grid">
        <div className="stat card">
          <span className="stat-label">Total spent</span>
          <strong className="stat-value">{formatINR(stats.total)}</strong>
          <small>{expenses.length} expenses</small>
        </div>
        <div className="stat card">
          <span className="stat-label">Your balance</span>
          <strong className="stat-value">
            {stats.myBalance ? formatINR(Math.abs(stats.myBalance.balance)) : "—"}
          </strong>
          <small>
            {stats.myBalance
              ? stats.myBalance.balance > 0
                ? "you are owed"
                : stats.myBalance.balance < 0
                  ? "you owe"
                  : "all settled"
              : "add yourself as a member to track"}
          </small>
        </div>
        <div className="stat card">
          <span className="stat-label">Top spender</span>
          <strong className="stat-value">{stats.topSpender?.paid ? stats.topSpender.name : "—"}</strong>
          <small>{stats.topSpender?.paid ? formatINR(stats.topSpender.paid) + " paid" : "no expenses yet"}</small>
        </div>
        <div className="stat card">
          <span className="stat-label">Equal share each</span>
          <strong className="stat-value">
            {settlements ? formatINR(settlements.sharePerPerson) : "—"}
          </strong>
          <small>total ÷ {members.length} members</small>
        </div>
      </section>

      {expenses.length > 0 && (
        <Suspense fallback={<div className="skeleton wide" />}>
          <Charts byCategory={stats.byCategory} paidByMember={stats.paidByMember} byMonth={stats.byMonth} />
        </Suspense>
      )}

      <div className="two-col">
        <section className="card">
          <h2>{editingId ? "Edit expense" : "Add an expense"}</h2>
          <form onSubmit={saveExpense} className="stack">
            <label>
              Description
              <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Dinner" />
            </label>
            <div className="row">
              <label className="grow">
                Amount (₹)
                <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="900" />
              </label>
              <label className="grow">
                Date
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </label>
            </div>
            <div className="row">
              <label className="grow">
                Paid by
                <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
                  {members.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </label>
              <label className="grow">
                Category
                <select value={category} onChange={(e) => setCategory(e.target.value)}>
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>{c.icon} {c.label}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Notes (optional)
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything to remember?" />
            </label>
            <label>
              Split
              <select value={splitType} onChange={(e) => setSplitType(e.target.value)}>
                <option value="equal">Equal</option>
                <option value="percentage">By percentage</option>
                <option value="exact">Exact amounts</option>
                <option value="shares">By shares</option>
              </select>
            </label>
            {splitType === "equal" ? (
              <fieldset>
                <legend>Shared by (untick anyone not sharing)</legend>
                {members.map((m) => (
                  <label key={m} className="check">
                    <input
                      type="checkbox"
                      checked={sharedBy.includes(m)}
                      onChange={(e) =>
                        setSharedBy(e.target.checked ? [...sharedBy, m] : sharedBy.filter((x) => x !== m))
                      }
                    />{" "}
                    {m}
                  </label>
                ))}
              </fieldset>
            ) : (
              <fieldset>
                <legend>{splitHint}</legend>
                {members.map((m) => (
                  <div className="row split-row" key={m}>
                    <span className="grow">{m}</span>
                    <input
                      inputMode="decimal"
                      placeholder={splitType === "percentage" ? "%" : splitType === "exact" ? "₹" : "shares"}
                      value={splitValues[m] || ""}
                      onChange={(e) => setSplitValues({ ...splitValues, [m]: e.target.value })}
                      aria-label={`${m} split value`}
                    />
                  </div>
                ))}
              </fieldset>
            )}
            <button type="submit" className="primary">
              {editingId ? "Save changes" : "Add expense"}
            </button>
            {editingId && (
              <button type="button" className="link" onClick={resetForm}>Cancel edit</button>
            )}
          </form>
        </section>

        <section className="card settle-card">
          <h2>Settle up</h2>
          {!settlements ? (
            <p>Working out who pays whom…</p>
          ) : settlements.payments.length === 0 ? (
            <div className="empty">
              <span className="empty-icon">🎉</span>
              <p><strong>All settled</strong> — nobody owes anything.</p>
            </div>
          ) : (
            <>
              <p className="hint">The fewest payments to make everyone even:</p>
              <ul className="payments">
                {settlements.payments.map((p, i) => (
                  <li key={`${p.from}-${p.to}-${i}`}>
                    <span>
                      <span className="avatar sm">{p.from.slice(0, 1)}</span> <strong>{p.from}</strong>
                      {" → "}
                      <span className="avatar sm">{p.to.slice(0, 1)}</span> <strong>{p.to}</strong>
                    </span>
                    <span className="row">
                      <strong>{formatINR(p.amount)}</strong>
                      <button className="ghost small" onClick={() => markPaid(p)}>Mark paid</button>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}

          <h3>Balances</h3>
          <ul className="balances">
            {settlements?.balances.map((b) => (
              <li key={b.name}>
                <span><strong>{b.name}</strong> paid {formatINR(b.paid)} · share {formatINR(b.share)}</span>
                <span className={b.balance > 0 ? "pos" : b.balance < 0 ? "neg" : ""}>
                  {b.balance > 0 ? `owed ${formatINR(b.balance)}` : b.balance < 0 ? `owes ${formatINR(Math.abs(b.balance))}` : "settled"}
                </span>
              </li>
            ))}
          </ul>

          {history.length > 0 && (
            <>
              <h3>Settlement history</h3>
              <ul className="history">
                {history.map((h) => (
                  <li key={h._id}>
                    ✅ {h.from} paid {h.to} {formatINR(h.amount)}
                    <small> · {new Date(h.paidAt).toLocaleDateString("en-IN")}</small>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      <section className="card">
        <div className="card-head">
          <h2>Expenses ({visibleExpenses.length}{visibleExpenses.length !== expenses.length ? ` of ${expenses.length}` : ""})</h2>
        </div>
        <div className="filters">
          <input placeholder="🔍 Search expenses…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search expenses" />
          <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)} aria-label="Filter by category">
            <option value="all">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>{c.icon} {c.label}</option>
            ))}
          </select>
          <select value={filterMember} onChange={(e) => setFilterMember(e.target.value)} aria-label="Filter by member">
            <option value="all">Paid by anyone</option>
            {members.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} aria-label="From date" />
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} aria-label="To date" />
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort expenses">
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="highest">Highest amount</option>
            <option value="lowest">Lowest amount</option>
          </select>
        </div>

        {expenses.length === 0 ? (
          <div className="empty">
            <span className="empty-icon">🧾</span>
            <p><strong>No expenses yet.</strong></p>
            <p className="hint">Add the first one above — try the brief example: Aman pays ₹900, Riya pays ₹300.</p>
          </div>
        ) : visibleExpenses.length === 0 ? (
          <div className="empty">
            <span className="empty-icon">🔍</span>
            <p><strong>Nothing matches those filters.</strong></p>
            <button
              className="link"
              onClick={() => { setSearch(""); setFilterCategory("all"); setFilterMember("all"); setFromDate(""); setToDate(""); }}
            >
              Clear filters
            </button>
          </div>
        ) : (
          <ul className="expenses">
            {visibleExpenses.map((x) => {
              const cat = categoryOf(x.category);
              return (
                <li key={x.id}>
                  <span className="cat-icon" style={{ background: `${cat.color}22` }}>{cat.icon}</span>
                  <span className="grow">
                    <strong>{x.description}</strong>
                    <small className="hint block">
                      {new Date(x.date).toLocaleDateString("en-IN")} · {cat.label} · paid by {x.paidBy} ·{" "}
                      {x.splitType && x.splitType !== "equal"
                        ? `${x.splitType} split`
                        : `shared by ${(x.sharedBy?.length ? x.sharedBy : members).join(", ")}`}
                      {x.notes ? ` · ${x.notes}` : ""}
                    </small>
                  </span>
                  <strong>{formatINR(x.amount)}</strong>
                  <span className="row">
                    <button className="ghost small" onClick={() => startEdit(x)}>Edit</button>
                    <button className="ghost small danger" onClick={() => deleteExpense(x.id)}>Delete</button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>Activity</h2>
        {activity.length === 0 ? (
          <p className="hint">Nothing yet — activity will appear here as the group changes.</p>
        ) : (
          <ul className="activity">
            {activity.map((a) => (
              <li key={a._id}>
                <span>{a.message}</span>
                <small className="hint">{new Date(a.createdAt).toLocaleString("en-IN")}</small>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
