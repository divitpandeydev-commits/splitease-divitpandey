// SplitEasy Week 4 — settle-up tests (Node's built-in test runner).
// Run from the server folder once settlements.js is in server/utils/:
//   node --test utils/settlements.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateSettlements } from "./settlements.js";

// After applying every payment, each balance must be exactly zero.
function assertAllSettled(result) {
  const left = new Map(result.balances.map((b) => [b.name, b.balance]));
  for (const p of result.payments) {
    left.set(p.from, Math.round((left.get(p.from) + p.amount) * 100) / 100);
    left.set(p.to, Math.round((left.get(p.to) - p.amount) * 100) / 100);
  }
  for (const [name, balance] of left) {
    assert.equal(balance, 0, `${name} should end at zero, got ${balance}`);
  }
}

test("brief case 1: three people, Aman 900 / Riya 300 / Karan 0", () => {
  const result = calculateSettlements(
    ["Aman", "Riya", "Karan"],
    [
      { amount: 900, paidBy: "Aman" },
      { amount: 300, paidBy: "Riya" },
    ]
  );
  assert.equal(result.total, 1200);
  assert.equal(result.sharePerPerson, 400);
  assert.deepEqual(result.payments, [
    { from: "Karan", to: "Aman", amount: 400 },
    { from: "Riya", to: "Aman", amount: 100 },
  ]);
  assertAllSettled(result);
});

test("brief case 2: four people, A 1000 / B 600 / C, D 0", () => {
  const result = calculateSettlements(
    ["A", "B", "C", "D"],
    [
      { amount: 1000, paidBy: "A" },
      { amount: 600, paidBy: "B" },
    ]
  );
  assert.equal(result.payments.length, 3);
  const owed = Object.fromEntries(result.balances.map((b) => [b.name, b.balance]));
  assert.deepEqual(owed, { A: 600, B: 200, C: -400, D: -400 });
  assertAllSettled(result);
});

test("brief case 3: already even means no payments", () => {
  const result = calculateSettlements(
    ["Aman", "Riya"],
    [
      { amount: 500, paidBy: "Aman" },
      { amount: 500, paidBy: "Riya" },
    ]
  );
  assert.deepEqual(result.payments, []);
  assertAllSettled(result);
});

test("brief case 4: no expenses means no payments and no crash", () => {
  const result = calculateSettlements(["Aman", "Riya", "Karan"], []);
  assert.equal(result.total, 0);
  assert.deepEqual(result.payments, []);
  assertAllSettled(result);
});

test("rounding: 100 split three ways leaves no fake paise payment", () => {
  const result = calculateSettlements(
    ["A", "B", "C"],
    [{ amount: 100, paidBy: "A" }]
  );
  assert.equal(result.payments.length, 2);
  assertAllSettled(result);
});

test("sharedBy subset: only the sharers carry that expense", () => {
  const result = calculateSettlements(
    ["Aman", "Riya", "Karan"],
    [{ amount: 600, paidBy: "Aman", sharedBy: ["Aman", "Riya"] }]
  );
  assert.deepEqual(result.payments, [
    { from: "Riya", to: "Aman", amount: 300 },
  ]);
  assertAllSettled(result);
});
