// Loading placeholder shown while groups/expenses are fetched.
export default function SkeletonDashboard() {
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

