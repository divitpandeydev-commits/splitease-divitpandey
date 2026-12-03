import { useEffect, useMemo, useState } from "react";
import { calcBalances, formatINR } from "./balances.js";

const THEMES = {
  "hostel mess": "Hostel Mess",
  trip: "Trip",
  "flat rent": "Flat Rent",
  party: "Party",
};

const TEST_EXAMPLE = {
  people: ["Aman", "Riya", "Karan"],
  expenses: [
    { id: "ex1", description: "Dinner", amount: 900, paidBy: "Aman", sharedBy: ["Aman", "Riya", "Karan"] },
    { id: "ex2", description: "Snacks", amount: 300, paidBy: "Riya", sharedBy: ["Aman", "Riya", "Karan"] },
  ],
};

function loadSaved() {
  try {
    const raw = localStorage.getItem("spliteasy-week1");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function App() {
  const saved = loadSaved();
  const [theme, setTheme] = useState(saved?.theme || "flat rent");
  const [people, setPeople] = useState(saved?.people || []);
  const [newPerson, setNewPerson] = useState("");
  const [expenses, setExpenses] = useState(saved?.expenses || []);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [paidBy, setPaidBy] = useState("");
  const [sharedBy, setSharedBy] = useState([]);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    localStorage.setItem(
      "spliteasy-week1",
      JSON.stringify({ theme, people, expenses })
    );
  }, [theme, people, expenses]);

  // Keep the payer / share defaults in step with the group.
  useEffect(() => {
    if (people.length > 0 && !people.includes(paidBy)) setPaidBy(people[0]);
    setSharedBy((prev) => (prev.length === 0 ? people : prev.filter((p) => people.includes(p))));
  }, [people, paidBy]);

  const { total, sharePerPerson, balances } = useMemo(
    () => calcBalances(people, expenses),
    [people, expenses]
  );

  function addPerson(e) {
    e.preventDefault();
    const name = newPerson.trim();
    if (!name) return;
    if (people.includes(name)) return setNotice(`${name} is already in the group.`);
    if (people.length >= 6) return setNotice("SplitEasy Week 1 allows 2–6 people.");
    setPeople([...people, name]);
    setNewPerson("");
    setNotice("");
  }

  function removePerson(name) {
    if (expenses.some((x) => x.paidBy === name || x.sharedBy?.includes(name))) {
      return setNotice(`Delete ${name}'s expenses first, then remove them.`);
    }
    setPeople(people.filter((p) => p !== name));
  }

  function addExpense(e) {
    e.preventDefault();
    if (people.length < 2) return setNotice("Add at least 2 people first.");
    if (!description.trim()) return setNotice("Add a short description, e.g. Dinner.");
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0)
      return setNotice("Amount must be more than 0.");
    if (!paidBy) return setNotice("Choose who paid.");
    const sharing = sharedBy.length > 0 ? sharedBy : people;
    setExpenses([
      ...expenses,
      {
        id: `ex-${Date.now()}`,
        description: description.trim(),
        amount: value,
        paidBy,
        sharedBy: sharing,
      },
    ]);
    setDescription("");
    setAmount("");
    setNotice("");
  }

  function loadTestExample() {
    setPeople(TEST_EXAMPLE.people);
    setExpenses(TEST_EXAMPLE.expenses);
    setNotice("Test example loaded — check the balances below match the brief.");
  }

  return (
    <main className="page">
      <h1>SplitEasy — {THEMES[theme]}</h1>
      <p className="sub">
        Add 2–6 people, log shared expenses, and see who is owed and who owes.
        Week 1 only: React (Vite), data in the browser.
      </p>

      <section className="card">
        <label>
          Theme{" "}
          <select value={theme} onChange={(e) => setTheme(e.target.value)}>
            {Object.entries(THEMES).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </label>
        <button className="link" onClick={loadTestExample}>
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
          />
          <button type="submit">Add person</button>
        </form>
        {people.length === 0 && <p>Add at least 2 people to start.</p>}
        <ul className="chips">
          {people.map((p) => (
            <li key={p}>
              {p}{" "}
              <button onClick={() => removePerson(p)} aria-label={`Remove ${p}`}>×</button>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2>2 · Add an expense</h2>
        <form onSubmit={addExpense} className="stack">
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
              {people.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend>Shared by (stretch goal — untick anyone not sharing)</legend>
            {people.map((p) => (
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
                />{" "}
                {p}
              </label>
            ))}
          </fieldset>
          <button type="submit">Add expense</button>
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
                  {x.paidBy} · shared by {x.sharedBy.join(", ")}
                </span>
                <button onClick={() => setExpenses(expenses.filter((y) => y.id !== x.id))}>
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
        {people.length > 0 && (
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
