// SplitEasy Week 2 — API helper for the React app (new file for src/api.js).
// Talks to the Express backend. The base URL comes from VITE_API_URL when
// set (e.g. the deployed Render URL); locally it defaults to port 5000.

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

async function request(path, options = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status}).`);
  }
  return data;
}

// The server returns MongoDB documents (_id, createdAt, ...). The app works
// with `id`, so normalise here and keep the rest of the app unchanged.
function toPerson(p) {
  return { id: p._id, name: p.name };
}

function toExpense(x) {
  return {
    id: x._id,
    description: x.description,
    amount: x.amount,
    paidBy: x.paidBy,
    sharedBy: x.sharedBy || [],
    date: x.date,
  };
}

export const api = {
  async listPeople() {
    const people = await request("/api/people");
    return people.map(toPerson);
  },
  async addPerson(name) {
    return toPerson(await request("/api/people", {
      method: "POST",
      body: JSON.stringify({ name }),
    }));
  },
  async removePerson(id) {
    return request(`/api/people/${id}`, { method: "DELETE" });
  },
  async listExpenses() {
    const expenses = await request("/api/expenses");
    return expenses.map(toExpense);
  },
  async addExpense({ description, amount, paidBy, sharedBy }) {
    return toExpense(await request("/api/expenses", {
      method: "POST",
      body: JSON.stringify({ description, amount, paidBy, sharedBy }),
    }));
  },
  async updateExpense(id, updates) {
    return toExpense(await request(`/api/expenses/${id}`, {
      method: "PUT",
      body: JSON.stringify(updates),
    }));
  },
  async removeExpense(id) {
    return request(`/api/expenses/${id}`, { method: "DELETE" });
  },
};

export { API_URL };
