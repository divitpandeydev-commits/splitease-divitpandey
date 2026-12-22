// SplitEasy Week 4 (CodGen) — settle-up logic.
// Pure function: no database, no Express. Drop into server/utils/settlements.js.
//
// calculateSettlements(members, expenses)
//   members:  ["Aman", "Riya", "Karan"]
//   expenses: [{ amount, paidBy, sharedBy? }]  (sharedBy defaults to everyone,
//             matching the Week 1-3 balance maths in src/balances.js)
// Returns { total, sharePerPerson, balances, payments }
//   balances: [{ name, paid, share, balance }]  balance > 0 = owed money
//   payments: [{ from, to, amount }]           at most (members - 1) payments
//
// All maths is done in integer paise, so rounding can never create a fake
// payment or leave a 0.01 leftover: an expense split three ways gives the
// extra paise to the first sharers, and every balance ends exactly at zero
// after the payments are applied.

const toPaise = (rupees) => Math.round(Number(rupees || 0) * 100);
const toRupees = (paise) => paise / 100;

export function calculateSettlements(members, expenses) {
  const names = Array.isArray(members) ? members : [];
  const rows = new Map(
    names.map((name) => [name, { name, paidPaise: 0, sharePaise: 0 }])
  );
  let totalPaise = 0;

  for (const expense of Array.isArray(expenses) ? expenses : []) {
    const amountPaise = toPaise(expense?.amount);
    if (amountPaise <= 0) continue;
    const payer = rows.get(expense.paidBy);
    if (!payer) continue;

    const sharers = (
      Array.isArray(expense.sharedBy) && expense.sharedBy.length > 0
        ? expense.sharedBy
        : names
    ).filter((name) => rows.has(name));
    if (sharers.length === 0) continue;

    totalPaise += amountPaise;
    payer.paidPaise += amountPaise;

    // Equal split in paise; the remainder (0, 1 or 2 paise) goes one each
    // to the first sharers so the shares always add up to the amount.
    const base = Math.floor(amountPaise / sharers.length);
    let remainder = amountPaise - base * sharers.length;
    for (const name of sharers) {
      rows.get(name).sharePaise += base + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder -= 1;
    }
  }

  const balances = names.map((name) => {
    const row = rows.get(name);
    return {
      name,
      paid: toRupees(row.paidPaise),
      share: toRupees(row.sharePaise),
      balance: toRupees(row.paidPaise - row.sharePaise),
    };
  });

  // Greedy settle-up: biggest debtor pays biggest creditor the smaller of
  // the two amounts, repeat until everyone is at zero.
  const working = balances
    .map((b) => ({ name: b.name, paise: toPaise(b.balance) }))
    .filter((b) => b.paise !== 0);
  const payments = [];

  while (working.length > 0) {
    working.sort((a, b) => a.paise - b.paise);
    const debtor = working[0]; // most negative: owes the most
    const creditor = working[working.length - 1]; // most positive: owed most
    if (debtor.paise >= 0 || creditor.paise <= 0) break;

    const amountPaise = Math.min(-debtor.paise, creditor.paise);
    payments.push({
      from: debtor.name,
      to: creditor.name,
      amount: toRupees(amountPaise),
    });
    debtor.paise += amountPaise;
    creditor.paise -= amountPaise;
    for (let i = working.length - 1; i >= 0; i -= 1) {
      if (working[i].paise === 0) working.splice(i, 1);
    }
  }

  return {
    total: toRupees(totalPaise),
    sharePerPerson:
      names.length > 0 ? toRupees(Math.round(totalPaise / names.length)) : 0,
    balances,
    payments,
  };
}
