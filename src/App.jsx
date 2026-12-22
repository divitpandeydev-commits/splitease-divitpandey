import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";

const Charts = lazy(() => import("./Charts.jsx"));
import { formatINR } from "./balances.js";
import {
  api,
  clearSession,
  getSavedUser,
  getToken,
  setUnauthorizedHandler,
} from "./api.js";

// SplitEasy — advanced dashboard.
// Login/register -> dashboard of your private groups -> group workspace
// with stats, charts, searchable/filterable expenses (categories, notes,
// dates, unequal splits), settle-up with mark-as-paid + history, an
// activity feed and CSV export. Dark/light theme is persisted.

const CATEGORIES = [
  { id: "food", label: "Food", icon: "🍔", color: "#f59e0b" },
  { id: "travel", label: "Travel", icon: "✈️", color: "#06b6d4" },
  { id: "rent", label: "Rent", icon: "🏠", color: "#8b5cf6" },
  { id: "bills", label: "Bills", icon: "🧾", color: "#ec4899" },
  { id: "shopping", label: "Shopping", icon: "🛍️", color: "#22c55e" },
  { id: "other", label: "Other", icon: "📦", color: "#94a3b8" },
];
const categoryOf = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[5];

const TEST_EXAMPLE = {
  groupName: "Flat Rent (test example)",
  members: ["Aman", "Riya", "Karan"],
  expenses: [
    { description: "Dinner", amount: 900, paidBy: "Aman", category: "food", sharedBy: ["Aman", "Riya", "Karan"] },
    { description: "Snacks", amount: 300, paidBy: "Riya", category: "food", sharedBy: ["Aman", "Riya", "Karan"] },
  ],
};

function useTheme() {
  const [theme, setTheme] = useState(
    () => localStorage.getItem("spliteasy-theme") || "light"
  );
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("spliteasy-theme", theme);
  }, [theme]);
  return [theme, () => setTheme(theme === "dark" ? "light" : "dark")];
}

export default function App() {
  const [theme, toggleTheme] = useTheme();
  const [user, setUser] = useState(() => (getToken() ? getSavedUser() : null));
  const [groups, setGroups] = useState([]);
  const [openGroup, setOpenGroup] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));
  const [serverError, setServerError] = useState("");

  const logout = useCallback(() => {
    clearSession();
    setUser(null);
    setGroups([]);
    setOpenGroup(null);
    setServerError("");
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const loadGroups = useCallback(async () => {
    const groupsFromApi = await api.listGroups();
    setGroups(groupsFromApi);
    return groupsFromApi;
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const [me] = await Promise.all([api.me(), loadGroups()]);
        if (cancelled) return;
        setUser(me);
        setServerError("");
      } catch {
        if (cancelled) return;
        if (getToken()) {
          setServerError(
            "Could not reach the server. It may be waking up (free plan) — wait a few seconds and refresh."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.email]);

  if (!user) {
    return <AuthScreen onLoggedIn={setUser} theme={theme} toggleTheme={toggleTheme} />;
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">₹</span>
          <div>
            <strong>SplitEasy</strong>
            <small>Split. Settle. Done.</small>
          </div>
        </div>
        <nav className="side-nav">
          <button className={!openGroup ? "active" : ""} onClick={() => setOpenGroup(null)}>
            ▦ Dashboard
          </button>
          {groups.map((g) => (
            <button
              key={g.id}
              className={openGroup?.id === g.id ? "active" : ""}
              onClick={() => setOpenGroup(g)}
            >
              👥 {g.name}
            </button>
          ))}
        </nav>
        <div className="side-foot">
          <button className="ghost" onClick={toggleTheme}>
            {theme === "dark" ? "☀️ Light mode" : "🌙 Dark mode"}
          </button>
          <div className="user-chip">
            <span className="avatar">{(user.name || "?").slice(0, 1).toUpperCase()}</span>
            <span>
              <strong>{user.name}</strong>
              <small>{user.email}</small>
            </span>
          </div>
          <button className="ghost" onClick={logout}>Log out</button>
        </div>
      </aside>

      <main className="content">
        {serverError && <p className="banner error">{serverError}</p>}
        {loading ? (
          <SkeletonDashboard />
        ) : openGroup ? (
          <GroupScreen
            key={openGroup.id}
            group={openGroup}
            user={user}
            onBack={() => setOpenGroup(null)}
          />
        ) : (
          <Dashboard
            user={user}
            groups={groups}
            setGroups={setGroups}
            onOpen={setOpenGroup}
          />
        )}
      </main>
    </div>
  );
}

function SkeletonDashboard() {
  return (
    <div aria-label="Loading">
      <div className="skeleton title" />
      <div className="stat-grid">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="skeleton card-skel" />
        ))}
      </div>
      <div className="skeleton wide" />
    </div>
  );
}

function AuthScreen({ onLoggedIn, theme, toggleTheme }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (mode === "register" && !name.trim()) return setError("Please enter your name.");
    if (!email.trim()) return setError("Please enter your email.");
    if (!password) return setError("Please enter your password.");
    if (mode === "register" && password.length < 6)
      return setError("Password must be at least 6 characters.");
    setBusy(true);
    try {
      const user =
        mode === "register"
          ? await api.register({ name: name.trim(), email: email.trim(), password })
          : await api.login({ email: email.trim(), password });
      onLoggedIn(user);
    } catch (err) {
      setError(
        err.message === "Failed to fetch"
          ? "Could not reach the server. It may be waking up (free plan) — try again in a few seconds."
          : err.message
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <button className="ghost theme-float" onClick={toggleTheme}>
        {theme === "dark" ? "☀️" : "🌙"}
      </button>
      <section className="auth-hero">
        <span className="brand-mark big">₹</span>
        <h1>SplitEasy</h1>
        <p>
          Split shared expenses with your group — flat rent, trips, parties —
          and settle up with the fewest payments. Your groups are private to
          your account.
        </p>
        <ul className="feature-list">
          <li>⚖️ Equal, percentage, exact &amp; share splits</li>
          <li>📊 Category charts and spending trends</li>
          <li>✅ Mark settlements paid, full history</li>
          <li>⬇️ One-click CSV reports</li>
        </ul>
      </section>
      <section className="card auth-card">
        <h2>{mode === "login" ? "Welcome back" : "Create your account"}</h2>
        <form onSubmit={submit} className="stack">
          {mode === "register" && (
            <label>
              Name
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" />
            </label>
          )}
          <label>
            Email
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" type="email" autoComplete="email" />
          </label>
          <label>
            Password
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
            />
          </label>
          <button type="submit" className="primary" disabled={busy}>
            {busy ? "Please wait…" : mode === "login" ? "Log in" : "Register"}
          </button>
        </form>
        {error && <p className="banner error">{error}</p>}
        <p className="hint">
          {mode === "login" ? (
            <>New here? <button className="link" onClick={() => { setMode("register"); setError(""); }}>Create an account</button></>
          ) : (
            <>Already have an account? <button className="link" onClick={() => { setMode("login"); setError(""); }}>Log in</button></>
          )}
        </p>
      </section>
    </main>
  );
}

function Dashboard({ user, groups, setGroups, onOpen }) {
  const [groupName, setGroupName] = useState("");
  const [memberInputs, setMemberInputs] = useState(["", ""]);
  const [notice, setNotice] = useState("");

  async function createGroup(e) {
    e.preventDefault();
    const name = groupName.trim();
    const members = memberInputs.map((m) => m.trim()).filter(Boolean);
    if (!name) return setNotice("Give the group a name, e.g. Flat Rent.");
    if (members.length < 2) return setNotice("Add at least 2 members.");
    const lowered = members.map((m) => m.toLowerCase());
    if (new Set(lowered).size !== lowered.length)
      return setNotice("Member names must be different from each other.");
    try {
      const saved = await api.createGroup({ name, members });
      setGroups([...groups, saved]);
      setGroupName("");
      setMemberInputs(["", ""]);
      setNotice("");
      onOpen(saved);
    } catch (err) {
      setNotice(err.message);
    }
  }

  async function deleteGroup(group) {
    if (!window.confirm(`Delete "${group.name}" and all its expenses? This cannot be undone.`)) return;
    try {
      await api.deleteGroup(group.id);
      setGroups(groups.filter((g) => g.id !== group.id));
      setNotice("");
    } catch (err) {
      setNotice(err.message);
    }
  }

  async function loadTestExample() {
    try {
      const group = await api.createGroup({
        name: TEST_EXAMPLE.groupName,
        members: TEST_EXAMPLE.members,
      });
      for (const ex of TEST_EXAMPLE.expenses) await api.addExpense(group.id, ex);
      setGroups([...groups, group]);
      onOpen(group);
    } catch (err) {
      setNotice(err.message);
    }
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Hi {user.name} 👋</h1>
          <p className="sub">Your groups are private to your account.</p>
        </div>
      </header>

      <section className="stat-grid">
        <div className="stat card">
          <span className="stat-label">Groups</span>
          <strong className="stat-value">{groups.length}</strong>
          <small>private to you</small>
        </div>
        <div className="stat card">
          <span className="stat-label">People across groups</span>
          <strong className="stat-value">
            {new Set(groups.flatMap((g) => g.members)).size}
          </strong>
          <small>unique member names</small>
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Your groups</h2>
          <button className="link" onClick={loadTestExample}>
            Load the brief&apos;s test example (Aman / Riya / Karan)
          </button>
        </div>
        {groups.length === 0 ? (
          <div className="empty">
            <span className="empty-icon">👥</span>
            <p><strong>No groups yet.</strong></p>
            <p className="hint">Create your first group below — flat, trip, or party — and start splitting.</p>
          </div>
        ) : (
          <div className="group-grid">
            {groups.map((g) => (
              <article key={g.id} className="group-card">
                <h3>{g.name}</h3>
                <ul className="chips">
                  {g.members.map((m) => (
                    <li key={m}><span className="avatar sm">{m.slice(0, 1).toUpperCase()}</span>{m}</li>
                  ))}
                </ul>
                <div className="row">
                  <button className="primary" onClick={() => onOpen(g)}>Open</button>
                  <button className="ghost danger" onClick={() => deleteGroup(g)}>Delete</button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <h2>Create a group</h2>
        <form onSubmit={createGroup} className="stack">
          <label>
            Group name
            <input value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="e.g. Flat Rent" />
          </label>
          {memberInputs.map((member, i) => (
            <div className="row" key={i}>
              <input
                value={member}
                onChange={(e) =>
                  setMemberInputs(memberInputs.map((m, j) => (j === i ? e.target.value : m)))
                }
                placeholder={`Member ${i + 1} name`}
                aria-label={`Member ${i + 1} name`}
              />
              {memberInputs.length > 2 && (
                <button
                  type="button"
                  className="ghost"
                  onClick={() => setMemberInputs(memberInputs.filter((_, j) => j !== i))}
                  aria-label={`Remove member ${i + 1}`}
                >
                  ×
                </button>
              )}
            </div>
          ))}
          {memberInputs.length < 6 && (
            <button type="button" className="link" onClick={() => setMemberInputs([...memberInputs, ""])}>
              + Add another member (up to 6)
            </button>
          )}
          <button type="submit" className="primary">Create group</button>
        </form>
        {notice && <p className="banner error">{notice}</p>}
      </section>
    </>
  );
}

function GroupScreen({ group, user, onBack }) {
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
        const key = new Date(x.date).toLocaleDateString("en-IN", {
          month: "short",
          year: "2-digit",
        });
        acc[key] = (acc[key] || 0) + x.amount;
        return acc;
      }, {})
    ).map(([month, totalSpent]) => ({ month, total: totalSpent }));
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
