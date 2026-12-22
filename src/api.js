// SplitEasy Week 3 — API helper for the React app.
// Talks to the Express backend. The base URL comes from VITE_API_URL when
// set (e.g. the deployed Render URL); locally it defaults to port 5000.
//
// Week 3 adds login: the JWT from register/login is kept in localStorage
// and sent as "Authorization: Bearer <token>" on every request. If the
// server answers 401 (token missing, expired or invalid) the token is
// dropped and the app is told to go back to the login screen.

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const TOKEN_KEY = "spliteasy-token";
const USER_KEY = "spliteasy-user";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function getSavedUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY));
  } catch {
    return null;
  }
}

function saveSession({ token, user }) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  return user;
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

// App.jsx registers a callback here so a 401 anywhere logs the user out
// and shows the login screen, instead of every screen handling it.
let onUnauthorized = null;
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

async function request(path, options = {}) {
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (res.status === 401 && token) {
    // The saved token no longer works — forget it and log out.
    clearSession();
    if (onUnauthorized) onUnauthorized();
  }
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status}).`);
  }
  return data;
}

// The server returns MongoDB documents (_id, createdAt, ...). The app works
// with `id`, so normalise here and keep the rest of the app unchanged.
function toGroup(g) {
  return { id: g._id, name: g.name, members: g.members };
}

function toExpense(x) {
  return {
    id: x._id,
    description: x.description,
    amount: x.amount,
    paidBy: x.paidBy,
    sharedBy: x.sharedBy || [],
    date: x.date,
    category: x.category || "other",
    notes: x.notes || "",
    splitType: x.splitType || "equal",
    splitDetails: x.splitDetails || [],
  };
}

export const api = {
  // --- Accounts ---
  async register({ name, email, password }) {
    return saveSession(
      await request("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ name, email, password }),
      })
    );
  },
  async login({ email, password }) {
    return saveSession(
      await request("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      })
    );
  },
  async me() {
    const data = await request("/api/auth/me");
    return data.user;
  },

  // --- Groups (only ever the logged-in user's) ---
  async listGroups() {
    const groups = await request("/api/groups");
    return groups.map(toGroup);
  },
  async createGroup({ name, members }) {
    return toGroup(
      await request("/api/groups", {
        method: "POST",
        body: JSON.stringify({ name, members }),
      })
    );
  },
  async deleteGroup(id) {
    return request(`/api/groups/${id}`, { method: "DELETE" });
  },

  // --- Expenses inside a group ---
  async listExpenses(groupId) {
    const expenses = await request(`/api/groups/${groupId}/expenses`);
    return expenses.map(toExpense);
  },
  async addExpense(groupId, expense) {
    return toExpense(
      await request(`/api/groups/${groupId}/expenses`, {
        method: "POST",
        body: JSON.stringify(expense),
      })
    );
  },
  async updateExpense(groupId, expenseId, updates) {
    return toExpense(
      await request(`/api/groups/${groupId}/expenses/${expenseId}`, {
        method: "PUT",
        body: JSON.stringify(updates),
      })
    );
  },
  async removeExpense(groupId, expenseId) {
    return request(`/api/groups/${groupId}/expenses/${expenseId}`, {
      method: "DELETE",
    });
  },

  // --- Week 4: settle up (who pays whom) ---
  async getSettlements(groupId) {
    return request(`/api/groups/${groupId}/settlements`);
  },

  // --- Advanced upgrade ---
  async markSettlementPaid(groupId, { from, to, amount }) {
    return request(`/api/groups/${groupId}/settlements/pay`, {
      method: "POST",
      body: JSON.stringify({ from, to, amount }),
    });
  },
  async settlementHistory(groupId) {
    return request(`/api/groups/${groupId}/settlements/history`);
  },
  async activity(groupId) {
    return request(`/api/groups/${groupId}/activity`);
  },
  // CSV export returns a file, not JSON, so fetch it as a blob and
  // trigger a browser download.
  async exportCsv(groupId, groupName) {
    const token = getToken();
    const res = await fetch(`${API_URL}/api/groups/${groupId}/export.csv`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error(`Export failed (${res.status}).`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${groupName.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-spliteasy-report.csv`;
    link.click();
    URL.revokeObjectURL(url);
  },
};

export { API_URL };
