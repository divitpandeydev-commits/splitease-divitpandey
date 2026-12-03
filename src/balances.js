// Pure balance maths for SplitEasy Week 1 (CodGen).
// Kept separate from React so it can be tested with plain Node.
// Each expense: { description, amount, paidBy, sharedBy: [names] }
// sharedBy defaults to everyone when missing/empty.
// Returns { total, sharePerPerson, balances: [{ name, paid, share, balance }] }
// balance = paid - share: positive = owed money, negative = owes money.
export function calcBalances(people, expenses) {
  const total = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const balances = people.map((name) => {
    const paid = expenses
      .filter((e) => e.paidBy === name)
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const share = expenses.reduce((sum, e) => {
      const sharedBy =
        e.sharedBy && e.sharedBy.length > 0 ? e.sharedBy : people;
      return sharedBy.includes(name)
        ? sum + Number(e.amount || 0) / sharedBy.length
        : sum;
    }, 0);
    return {
      name,
      paid: round2(paid),
      share: round2(share),
      balance: round2(paid - share),
    };
  });
  return {
    total: round2(total),
    // Equal share shown in the UI when every expense is shared by all.
    sharePerPerson:
      people.length > 0 ? round2(total / people.length) : 0,
    balances,
  };
}

export function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export function formatINR(n) {
  return `₹${Number(n).toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}
