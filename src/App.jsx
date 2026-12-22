import { useCallback, useEffect, useState } from "react";
import {
  api,
  clearSession,
  getSavedUser,
  getToken,
  setUnauthorizedHandler,
} from "./services/api.js";
import { useTheme } from "./hooks/useTheme.js";
import AuthPage from "./pages/AuthPage.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import GroupPage from "./pages/GroupPage.jsx";
import SkeletonDashboard from "./components/Skeleton.jsx";

// App shell: session state, sidebar navigation, theme, and routing
// between the dashboard and a group's workspace. A 401 from the API
// anywhere logs the user out to the login screen.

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
    return <AuthPage onLoggedIn={setUser} theme={theme} toggleTheme={toggleTheme} />;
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
          <GroupPage
            key={openGroup.id}
            group={openGroup}
            user={user}
            onBack={() => setOpenGroup(null)}
          />
        ) : (
          <DashboardPage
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

