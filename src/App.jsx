import { useCallback, useEffect, useMemo, useState } from "react";
import { calcBalances, formatINR } from "./balances.js";
import {
  api,
  clearSession,
  getSavedUser,
  getToken,
  setUnauthorizedHandler,
} from "./api.js";

// SplitEasy Week 3 — accounts and user-owned groups.
// Screens: login / register -> your groups -> one group's expenses.
// The token lives in localStorage (see api.js), so refreshing while
// logged in stays logged in, and refreshing while logged out lands
// on the login screen. A 401 from the server logs you out everywhere.

const TEST_EXAMPLE = {
  groupName: "Flat Rent (test example)",
  members: ["Aman", "Riya", "Karan"],
  expenses: [
    { description: "Dinner", amount: 900, paidBy: "Aman", sharedBy: ["Aman", "Riya", "Karan"] },
    { description: "Snacks", amount: 300, paidBy: "Riya", sharedBy: ["Aman", "Riya", "Karan"] },
  ],
};

export default function App() {
  const [user, setUser] = useState(() => (getToken() ? getSavedUser() : null));
  const [groups, setGroups] = useState([]);
  const [openGroup, setOpenGroup] = useState(null); // group being viewed
  const [loading, setLoading] = useState(Boolean(getToken()));
  const [serverError, setServerError] = useState("");

  const logout = useCallback(() => {
    clearSession();
    setUser(null);
    setGroups([]);
    setOpenGroup(null);
    setServerError("");
  }, []);

  // Any 401 from the API (expired/invalid token) logs out to the login screen.
  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const loadGroups = useCallback(async () => {
    const groupsFromApi = await api.listGroups();
    setGroups(groupsFromApi);
    return groupsFromApi;
  }, []);

  // On start (or after login): confirm the saved token still works and
  // load this user's groups. No token = login screen, nothing to load.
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
        // A 401 already triggered logout via the handler in api.js.
        if (getToken()) {
          setServerError(
            "Could not reach the server. Start the backend (see README) and refresh."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Runs when the logged-in user changes (login/logout), not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.email]);

  if (!user) {
    return <AuthScreen onLoggedIn={setUser} />;
  }

  return (
    <main className="page">
      <header className="topbar">
        <div>
          <h1>SplitEasy</h1>
          <p className="sub">
            Hi {user.name} — your groups are private to your account.
          </p>
        </div>
        <button onClick={logout}>Log out</button>
      </header>

      {loading && <p className="notice">Loading your groups…</p>}
      {serverError && <p className="notice">{serverError}</p>}

      {openGroup ? (
        <GroupScreen
          group={openGroup}
          onBack={() => setOpenGroup(null)}
        />
      ) : (
        <GroupList
          groups={groups}
          setGroups={setGroups}
          onOpen={setOpenGroup}
          disabled={loading || Boolean(serverError)}
        />
      )}
    </main>
  );
}

// Login and register, with friendly errors from the server
// (wrong password, email already registered, password too short...).
function AuthScreen({ onLoggedIn }) {
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (mode === "register" && !name.trim())
      return setError("Please enter your name.");
    if (!email.trim()) return setError("Please enter your email.");
    if (!password) return setError("Please enter your password.");
    if (mode === "register" && password.length < 6)
      return setError("Password must be at least 6 characters.");

    setBusy(true);
    try {
      const user =
        mode === "register"
          ? await api.register({
              name: name.trim(),
              email: email.trim(),
              password,
            })
          : await api.login({ email: email.trim(), password });
      onLoggedIn(user);
    } catch (err) {
      // The server's message is already friendly, e.g.
      // "Invalid email or password." or "An account with this email
      // already exists. Please log in."
      setError(
        err.message === "Failed to fetch"
          ? "Could not reach the server. Start the backend (see README) and try again."
          : err.message
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <h1>SplitEasy</h1>
      <p className="sub">
        Split shared expenses with your group — flat rent, trips, parties.
        Log in to see your groups; they are private to your account.
      </p>

      <section className="card">
        <h2>{mode === "login" ? "Log in" : "Create your account"}</h2>
        <form onSubmit={submit} className="stack">
          {mode === "register" && (
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              aria-label="Your name"
              autoComplete="name"
            />
          )}
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            type="email"
            aria-label="Email"
            autoComplete="email"
          />
          <input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            type="password"
            aria-label="Password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
          />
          <button type="submit" disabled={busy}>
            {busy
              ? "Please wait…"
              : mode === "login"
                ? "Log in"
                : "Register"}
          </button>
        </form>
        {error && <p className="notice">{error}</p>}
        <p>
          {mode === "login" ? (
            <>
              New here?{" "}
              <button
                className="link"
                onClick={() => {
                  setMode("register");
                  setError("");
                }}
              >
                Create an account
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button
                className="link"
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
              >
                Log in
              </button>
            </>
          )}
        </p>
      </section>
    </main>
  );
}

// Your groups: create one (name + 2–6 member names), open it, delete it.
function GroupList({ groups, setGroups, onOpen, disabled }) {
  const [groupName, setGroupName] = useState("");
  const [memberInputs, setMemberInputs] = useState(["", ""]);
  const [notice, setNotice] = useState("");

  function setMember(index, value) {
    setMemberInputs(memberInputs.map((m, i) => (i === index ? value : m)));
  }

  async function createGroup(e) {
    e.preventDefault();
    const name = groupName.trim();
    const members = memberInputs.map((m) => m.trim()).filter(Boolean);
    if (!name) return setNotice("Give the group a name, e.g. Flat Rent.");
    if (members.length < 2)
      return setNotice("Add at least 2 members.");
    const lowered = members.map((m) => m.toLowerCase());
    if (new Set(lowered).size !== lowered.length)
      return setNotice("Member names must be different from each other.");
    try {
      const saved = await api.createGroup({ name, members });
      setGroups([...groups, saved]);
      setGroupName("");
      setMemberInputs(["", ""]);
      setNotice("");
    } catch (err) {
      setNotice(err.message);
    }
  }

  async function deleteGroup(group) {
    if (
      !window.confirm(
        `Delete "${group.name}" and all its expenses? This cannot be undone.`
      )
    )
      return;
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
      for (const ex of TEST_EXAMPLE.expenses) {
        await api.addExpense(group.id, ex);
      }
      setGroups([...groups, group]);
      setNotice(
        "Test example group created — open it to check the balances match the brief."
      );
    } catch (err) {
      setNotice(err.message);
    }
  }

  return (
    <>
      <section className="card">
        <h2>Your groups ({groups.length})</h2>
        {groups.length === 0 ? (
          <p>No groups yet — create your first one below.</p>
        ) : (
          <ul className="groups">
            {groups.map((g) => (
              <li key={g.id}>
                <span>
                  <strong>{g.name}</strong>
                  <br />
                  <span className="hint">{g.members.join(", ")}</span>
                </span>
                <span className="actions">
                  <button onClick={() => onOpen(g)} disabled={disabled}>
                    Open
                  </button>{" "}
                  <button onClick={() => deleteGroup(g)} disabled={disabled}>
                    Delete
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
        <button className="link" onClick={loadTestExample} disabled={disabled}>
          Load the brief&apos;s test example (Aman / Riya / Karan)
        </button>
      </section>

      <section className="card">
        <h2>Create a group</h2>
        <form onSubmit={createGroup} className="stack">
          <input
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            placeholder="Group name, e.g. Flat Rent"
            aria-label="Group name"
            disabled={disabled}
          />
          {memberInputs.map((member, i) => (
            <div className="row" key={i}>
              <input
                value={member}
                onChange={(e) => setMember(i, e.target.value)}
                placeholder={`Member ${i + 1} name`}
                aria-label={`Member ${i + 1} name`}
                disabled={disabled}
              />
              {memberInputs.length > 2 && (
                <button
                  type="button"
                  onClick={() =>
                    setMemberInputs(memberInputs.filter((_, j) => j !== i))
                  }
                  aria-label={`Remove member ${i + 1}`}
                  disabled={disabled}
                >
                  ×
                </button>
              )}
            </div>
          ))}
          {memberInputs.length < 6 && (
            <button
              type="button"
              className="link"
              onClick={() => setMemberInputs([...memberInputs, ""])}
              disabled={disabled}
            >
              + Add another member (up to 6)
            </button>
          )}
          <button type="submit" disabled={disabled}>
            Create group
          </button>
        </form>
        {notice && <p className="notice">{notice}</p>}
      </section>
    </>
  );
}

// One group's expenses and balances — the Week 2 expense UI, now scoped
// to this group's members.
function GroupScreen({ group, onBack }) {
  const members = group.members;
  const [expenses, setExpenses] = useState([]);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [paidBy, setPaidBy] = useState(members[0] || "");
  const [sharedBy, setSharedBy] = useState(members);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  // Week 4: settle-up payments from the server (who pays whom).
  const [settlements, setSettlements] = useState(null);
  const [settlementsError, setSettlementsError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const expensesFromApi = await api.listExpenses(group.id);
        if (cancelled) return;
        setExpenses(expensesFromApi);
      } catch (err) {
        if (!cancelled) setNotice(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [group.id]);

  const { total, sharePerPerson, balances } = useMemo(
    () => calcBalances(members, expenses),
    [members, expenses]
  );

  // Week 4: ask the server who should pay whom. Re-runs whenever the
  // expenses change, so adding/editing/deleting an expense refreshes the
  // settle-up list straight away.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await api.getSettlements(group.id);
        if (cancelled) return;
        setSettlements(result);
        setSettlementsError("");
      } catch (err) {
        if (!cancelled) setSettlementsError(err.message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [group.id, expenses]);

  function resetExpenseForm() {
    setDescription("");
    setAmount("");
    setPaidBy(members[0] || "");
    setSharedBy(members);
    setEditingId(null);
  }

  function startEdit(x) {
    setDescription(x.description);
    setAmount(String(x.amount));
    setPaidBy(x.paidBy);
    setSharedBy(x.sharedBy && x.sharedBy.length > 0 ? x.sharedBy : members);
    setEditingId(x.id);
    setNotice("");
  }

  async function saveExpense(e) {
    e.preventDefault();
    if (!description.trim())
      return setNotice("Add a short description, e.g. Dinner.");
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0)
      return setNotice("Amount must be more than 0.");
    if (!paidBy) return setNotice("Choose who paid.");
    if (sharedBy.length === 0)
      return setNotice("Tick at least one person sharing this expense.");
    try {
      if (editingId) {
        const updated = await api.updateExpense(group.id, editingId, {
          description: description.trim(),
          amount: value,
          paidBy,
          sharedBy,
        });
        setExpenses(expenses.map((x) => (x.id === editingId ? updated : x)));
        setNotice("Expense updated.");
      } else {
        const saved = await api.addExpense(group.id, {
          description: description.trim(),
          amount: value,
          paidBy,
          sharedBy,
        });
        setExpenses([saved, ...expenses]);
        setNotice("");
      }
      resetExpenseForm();
    } catch (err) {
      setNotice(err.message);
    }
  }

  async function deleteExpense(id) {
    try {
      await api.removeExpense(group.id, id);
      setExpenses(expenses.filter((x) => x.id !== id));
      if (editingId === id) resetExpenseForm();
    } catch (err) {
      setNotice(err.message);
    }
  }

  return (
    <>
      <p>
        <button className="link" onClick={onBack}>
          ← All groups
        </button>
      </p>
      <h2 className="group-title">{group.name}</h2>
      <ul className="chips">
        {members.map((m) => (
          <li key={m}>{m}</li>
        ))}
      </ul>

      {loading && <p className="notice">Loading expenses…</p>}

      <section className="card">
        <h2>{editingId ? "Edit expense" : "Add an expense"}</h2>
        <form onSubmit={saveExpense} className="stack">
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description, e.g. Dinner"
            aria-label="Expense description"
          />
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount (₹)"
            inputMode="decimal"
            aria-label="Expense amount in rupees"
          />
          <label>
            Paid by{" "}
            <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
              {members.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend>Shared by (untick anyone not sharing)</legend>
            {members.map((m) => (
              <label key={m} className="check">
                <input
                  type="checkbox"
                  checked={sharedBy.includes(m)}
                  onChange={(e) =>
                    setSharedBy(
                      e.target.checked
                        ? [...sharedBy, m]
                        : sharedBy.filter((x) => x !== m)
                    )
                  }
                />{" "}
                {m}
              </label>
            ))}
          </fieldset>
          <button type="submit">
            {editingId ? "Save changes" : "Add expense"}
          </button>
          {editingId && (
            <button type="button" className="link" onClick={resetExpenseForm}>
              Cancel edit
            </button>
          )}
        </form>
        {notice && <p className="notice">{notice}</p>}
      </section>

      <section className="card">
        <h2>Expenses</h2>
        {expenses.length === 0 && !loading ? (
          <p>No expenses yet.</p>
        ) : (
          <ul className="expenses">
            {expenses.map((x) => (
              <li key={x.id}>
                <span>
                  <strong>{x.description}</strong> — {formatINR(x.amount)} · paid
                  by {x.paidBy} · shared by{" "}
                  {(x.sharedBy && x.sharedBy.length > 0
                    ? x.sharedBy
                    : members
                  ).join(", ")}
                </span>
                <span className="actions">
                  <button onClick={() => startEdit(x)}>Edit</button>{" "}
                  <button onClick={() => deleteExpense(x.id)}>Delete</button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>Totals &amp; balances</h2>
        <p>
          Total spent: <strong>{formatINR(total)}</strong> · Equal share per
          person: <strong>{formatINR(sharePerPerson)}</strong>
        </p>
        <ul className="balances">
          {balances.map((b) => (
            <li key={b.name}>
              <strong>{b.name}</strong> — paid {formatINR(b.paid)}, share{" "}
              {formatINR(b.share)} ·{" "}
              {b.balance > 0
                ? `is owed ${formatINR(b.balance)}`
                : b.balance < 0
                  ? `owes ${formatINR(Math.abs(b.balance))}`
                  : "is settled"}
            </li>
          ))}
        </ul>
        <p className="hint">
          Brief test: Aman ₹900 + Riya ₹300, Karan ₹0 → total ₹1,200, share
          ₹400 each → Aman is owed ₹500, Riya owes ₹100, Karan owes ₹400.
        </p>
      </section>

      <section className="card">
        <h2>Settle up</h2>
        {settlementsError ? (
          <p className="notice">{settlementsError}</p>
        ) : !settlements ? (
          <p>Working out who pays whom…</p>
        ) : settlements.payments.length === 0 ? (
          <p>All settled — nobody owes anything. 🎉</p>
        ) : (
          <>
            <p className="hint">
              The fewest payments to make everyone even:
            </p>
            <ul className="balances">
              {settlements.payments.map((p, i) => (
                <li key={`${p.from}-${p.to}-${i}`}>
                  <span>
                    <strong>{p.from}</strong> pays <strong>{p.to}</strong>
                  </span>
                  <strong>{formatINR(p.amount)}</strong>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  );
}
