import { useState } from "react";
import { api } from "../services/api.js";

// Login / register screen with friendly server errors.
export default function AuthScreen({ onLoggedIn, theme, toggleTheme }) {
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

