import { useState } from "react";
import { api } from "../services/api.js";
import { TEST_EXAMPLE } from "../constants.js";

// Dashboard: your groups, create-group form, test example.
export default function Dashboard({ user, groups, setGroups, onOpen }) {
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

