// SplitEasy Week 4 (CodGen) — settle-up logic.
// Pure function: no database, no Express. Drop into server/utils/settlements.js.
//
// calculateSettlements(members, expenses, paidSettlements?)
//   members:  ["Aman", "Riya", "Karan"]
//   expenses: [{ amount, paidBy, sharedBy?, splitType?, splitDetails? }]
//             (sharedBy defaults to everyone, matching the Week 1-3
//             balance maths in src/balances.js; splitType can be
//             "equal" (default), "percentage", "exact" or "shares",
//             with splitDetails [{ name, value }] for unequal splits)
//   paidSettlements: [{ from, to, amount }] already paid — these reduce
//             what is still owed, so remaining payments shrink.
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

// Split amountPaise among weighted entries [{ name, weight }] in integer
// paise using largest-remainder rounding, so shares always add up exactly
// to the amount. Returns [{ name, sharePaise }].
function splitByWeights(amountPaise, entries) {
  const totalWeight = entries.reduce((sum, e) => sum + e.weight, 0);
  if (totalWeight <= 0) return entries.map((e) => ({ name: e.name, sharePaise: 0 }));
  const parts = entries.map((e) => {
    const exact = (amountPaise * e.weight) / totalWeight;
    return { name: e.name, sharePaise: Math.floor(exact), frac: exact - Math.floor(exact) };
  });
  let remainder = amountPaise - parts.reduce((sum, p) => sum + p.sharePaise, 0);
  const byFrac = [...parts].sort((a, b) => b.frac - a.frac);
  for (let i = 0; remainder > 0 && i < byFrac.length; i += 1) {
    byFrac[i].sharePaise += 1;
    remainder -= 1;
  }
  return parts;
}

export function calculateSettlements(members, expenses, paidSettlements = []) {
  const names = Array.isArray(members) ? members : [];
  const rows = new Map(
    names.map((name) => [name, { name, paidPaise: 0, sharePaise: 0, settledPaise: 0 }])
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

    // Unequal splits (advanced upgrade): percentage / exact / shares all
    // reduce to weights. "exact" values are rupee amounts, used as
    // weights so any tiny rounding difference is absorbed proportionally
    // and shares still add up to the expense total exactly.
    const splitType = expense.splitType || "equal";
    const details = Array.isArray(expense.splitDetails)
      ? expense.splitDetails.filter(
          (d) => d && rows.has(d.name) && Number(d.value) > 0
        )
      : [];
    if (splitType !== "equal" && details.length > 0) {
      const entries = details.map((d) => ({
        name: d.name,
        weight: Number(d.value),
      }));
      for (const part of splitByWeights(amountPaise, entries)) {
        rows.get(part.name).sharePaise += part.sharePaise;
      }
      continue;
    }

    // Equal split in paise; the remainder (0, 1 or 2 paise) goes one each
    // to the first sharers so the shares always add up to the amount.
    const base = Math.floor(amountPaise / sharers.length);
    let remainder = amountPaise - base * sharers.length;
    for (const name of sharers) {
      rows.get(name).sharePaise += base + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder -= 1;
    }
  }

  // Settlements already paid move balances towards zero: the payer's
  // balance rises by the amount, the receiver's falls by the amount.
  for (const paid of Array.isArray(paidSettlements) ? paidSettlements : []) {
    const from = rows.get(paid?.from);
    const to = rows.get(paid?.to);
    const amountPaise = toPaise(paid?.amount);
    if (!from || !to || amountPaise <= 0) continue;
    from.settledPaise += amountPaise;
    to.settledPaise -= amountPaise;
  }

  const balances = names.map((name) => {
    const row = rows.get(name);
    return {
      name,
      paid: toRupees(row.paidPaise),
      share: toRupees(row.sharePaise),
      settled: toRupees(row.settledPaise),
      balance: toRupees(row.paidPaise - row.sharePaise + row.settledPaise),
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
