import { useEffect, useMemo, useState } from "react";
import { calcBalances, formatINR } from "./balances.js";
import { api } from "./api.js";

const THEMES = {
  "hostel mess": "Hostel Mess",
  trip: "Trip",
  "flat rent": "Flat Rent",
  party: "Party",
};

const TEST_EXAMPLE = {
  people: ["Aman", "Riya", "Karan"],
  expenses: [
    { description: "Dinner", amount: 900, paidBy: "Aman", sharedBy: ["Aman", "Riya", "Karan"] },
    { description: "Snacks", amount: 300, paidBy: "Riya", sharedBy: ["Aman", "Riya", "Karan"] },
  ],
};

// Theme is UI-only, so it stays in the browser. People and expenses live
// on the server now (Week 2) — the server is the source of truth.
function loadTheme() {
  try {
    const raw = localStorage.getItem("spliteasy-week1");
    return raw ? JSON.parse(raw)?.theme || "flat rent" : "flat rent";
  } catch {
    return "flat rent";
  }
}

export default function App() {
  const [theme, setTheme] = useState(loadTheme);
  const [people, setPeople] = useState([]); // [{ id, name }]
  const [newPerson, setNewPerson] = useState("");
  const [expenses, setExpenses] = useState([]);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [paidBy, setPaidBy] = useState("");
  const [sharedBy, setSharedBy] = useState([]);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [serverError, setServerError] = useState("");
  const [editingId, setEditingId] = useState(null);

  const peopleNames = useMemo(
    () => people.map((p) => p.name),
    [people]
  );

  useEffect(() => {
    localStorage.setItem("spliteasy-week1", JSON.stringify({ theme }));
  }, [theme]);

  // Load people and expenses from the API on start.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [peopleFromApi, expensesFromApi] = await Promise.all([
          api.listPeople(),
          api.listExpenses(),
        ]);
        if (cancelled) return;
        setPeople(peopleFromApi);
        setExpenses(expensesFromApi);
        setServerError("");
      } catch (err) {
        if (!cancelled)
          setServerError(
            "Could not reach the server. Start the backend (see README) and refresh."
          );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep the payer / share defaults in step with the group.
  useEffect(() => {
    if (peopleNames.length > 0 && !peopleNames.includes(paidBy))
      setPaidBy(peopleNames[0]);
    setSharedBy((prev) =>
      prev.length === 0 ? peopleNames : prev.filter((p) => peopleNames.includes(p))
    );
  }, [peopleNames, paidBy]);

  const { total, sharePerPerson, balances } = useMemo(
    () => calcBalances(peopleNames, expenses),
    [peopleNames, expenses]
  );

  async function addPerson(e) {
    e.preventDefault();
    const name = newPerson.trim();
    if (!name) return;
    if (people.length >= 6)
      return setNotice("SplitEasy Week 1 allows 2–6 people.");
    try {
      const saved = await api.addPerson(name);
      setPeople([...people, saved]);
      setNewPerson("");
      setNotice("");
    } catch (err) {
      setNotice(err.message); // e.g. "Aman is already in the group."
    }
  }

  async function removePerson(name) {
    try {
      const person = people.find((p) => p.name === name);
      if (!person) return;
      await api.removePerson(person.id);
      // The server also deletes that person's expenses.
      setPeople(people.filter((p) => p.name !== name));
      setExpenses(expenses.filter((x) => x.paidBy !== name));
    } catch (err) {
      setNotice(err.message);
    }
  }

  function resetExpenseForm() {
    setDescription("");
    setAmount("");
    setEditingId(null);
  }

  function startEdit(x) {
    setDescription(x.description);
    setAmount(String(x.amount));
    setPaidBy(x.paidBy);
    setSharedBy(x.sharedBy && x.sharedBy.length > 0 ? x.sharedBy : peopleNames);
    setEditingId(x.id);
    setNotice("");
  }

  async function addExpense(e) {
    e.preventDefault();
    if (people.length < 2) return setNotice("Add at least 2 people first.");
    if (!description.trim()) return setNotice("Add a short description, e.g. Dinner.");
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0)
      return setNotice("Amount must be more than 0.");
    if (!paidBy) return setNotice("Choose who paid.");
    const sharing = sharedBy.length > 0 ? sharedBy : peopleNames;
    try {
      if (editingId) {
        const updated = await api.updateExpense(editingId, {
          description: description.trim(),
          amount: value,
          paidBy,
          sharedBy: sharing,
        });
        setExpenses(expenses.map((x) => (x.id === editingId ? updated : x)));
        setNotice("Expense updated.");
      } else {
        const saved = await api.addExpense({
          description: description.trim(),
          amount: value,
          paidBy,
          sharedBy: sharing,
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
      await api.removeExpense(id);
      setExpenses(expenses.filter((x) => x.id !== id));
      if (editingId === id) resetExpenseForm();
    } catch (err) {
      setNotice(err.message);
    }
  }

  async function loadTestExample() {
    try {
      for (const name of TEST_EXAMPLE.people) {
        try {
          await api.addPerson(name);
        } catch {
          /* already in the group */
        }
      }
      for (const ex of TEST_EXAMPLE.expenses) {
        await api.addExpense({
          description: ex.description,
          amount: ex.amount,
          paidBy: ex.paidBy,
          sharedBy: ex.sharedBy,
        });
      }
      const [peopleFromApi, expensesFromApi] = await Promise.all([
        api.listPeople(),
        api.listExpenses(),
      ]);
      setPeople(peopleFromApi);
      setExpenses(expensesFromApi);
      setNotice(
        "Test example loaded — check the balances below match the brief. (Clicking it again adds the two expenses a second time.)"
      );
    } catch (err) {
      setNotice(err.message);
    }
  }

  const formsDisabled = loading || Boolean(serverError);

  return (
    <main className="page">
      <h1>SplitEasy — {THEMES[theme]}</h1>
      <p className="sub">
        Add 2–6 people, log shared expenses, and see who is owed and who owes.
        Week 2: React + Express + MongoDB — data is saved on the server.
      </p>

      {loading && <p className="notice">Loading your group…</p>}
      {serverError && <p className="notice">{serverError}</p>}

      <section className="card">
        <label>
          Theme{" "}
          <select value={theme} onChange={(e) => setTheme(e.target.value)}>
            {Object.entries(THEMES).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </label>
        <button className="link" onClick={loadTestExample} disabled={formsDisabled}>
          Load the brief&apos;s test example (Aman / Riya / Karan)
        </button>
      </section>

      <section className="card">
        <h2>1 · Group ({people.length}/6)</h2>
        <form onSubmit={addPerson} className="row">
          <input
            value={newPerson}
            onChange={(e) => setNewPerson(e.target.value)}
            placeholder="Person's name"
            aria-label="Person's name"
            disabled={formsDisabled}
          />
          <button type="submit" disabled={formsDisabled}>Add person</button>
        </form>
        {people.length === 0 && !loading && <p>Add at least 2 people to start.</p>}
        <ul className="chips">
          {people.map((p) => (
            <li key={p.id}>
              {p.name}{" "}
              <button onClick={() => removePerson(p.name)} aria-label={`Remove ${p.name}`} disabled={formsDisabled}>×</button>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2>2 · {editingId ? "Edit expense" : "Add an expense"}</h2>
        <form onSubmit={addExpense} className="stack">
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description, e.g. Dinner"
            aria-label="Expense description"
            disabled={formsDisabled}
          />
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount (₹)"
            inputMode="decimal"
            aria-label="Expense amount in rupees"
            disabled={formsDisabled}
          />
          <label>
            Paid by{" "}
            <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)} disabled={formsDisabled}>
              {peopleNames.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend>Shared by (stretch goal — untick anyone not sharing)</legend>
            {peopleNames.map((p) => (
              <label key={p} className="check">
                <input
                  type="checkbox"
                  checked={sharedBy.includes(p)}
                  onChange={(e) =>
                    setSharedBy(
                      e.target.checked
                        ? [...sharedBy, p]
                        : sharedBy.filter((x) => x !== p)
                    )
                  }
                  disabled={formsDisabled}
                />{" "}
                {p}
              </label>
            ))}
          </fieldset>
          <button type="submit" disabled={formsDisabled}>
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
        <h2>3 · Expenses</h2>
        {expenses.length === 0 ? (
          <p>No expenses yet.</p>
        ) : (
          <ul className="expenses">
            {expenses.map((x) => (
              <li key={x.id}>
                <span>
                  <strong>{x.description}</strong> — {formatINR(x.amount)} · paid by{" "}
                  {x.paidBy} · shared by{" "}
                  {(x.sharedBy && x.sharedBy.length > 0 ? x.sharedBy : peopleNames).join(", ")}
                </span>
                <button onClick={() => startEdit(x)} disabled={formsDisabled}>
                  Edit
                </button>{" "}
                <button onClick={() => deleteExpense(x.id)} disabled={formsDisabled}>
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>4 · Totals &amp; balances</h2>
        <p>
          Total spent: <strong>{formatINR(total)}</strong> · Equal share per person:{" "}
          <strong>{formatINR(sharePerPerson)}</strong>
        </p>
        {peopleNames.length > 0 && (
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
        )}
        <p className="hint">
          Brief test: Aman ₹900 + Riya ₹300, Karan ₹0 → total ₹1,200, share ₹400
          each → Aman is owed ₹500, Riya owes ₹100, Karan owes ₹400.
        </p>
      </section>
    </main>
  );
}
