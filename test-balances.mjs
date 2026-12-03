import { calcBalances } from "./src/balances.js";

// The exact test from the CodGen Week 1 brief.
const people = ["Aman", "Riya", "Karan"];
const expenses = [
  { description: "Dinner", amount: 900, paidBy: "Aman", sharedBy: people },
  { description: "Snacks", amount: 300, paidBy: "Riya", sharedBy: people },
];
const result = calcBalances(people, expenses);
console.log(JSON.stringify(result, null, 2));

const expected = {
  total: 1200,
  sharePerPerson: 400,
  balances: [
    { name: "Aman", paid: 900, share: 400, balance: 500 },
    { name: "Riya", paid: 300, share: 400, balance: -100 },
    { name: "Karan", paid: 0, share: 400, balance: -400 },
  ],
};
const pass = JSON.stringify(result) === JSON.stringify(expected);
console.log(pass ? "PASS: matches the brief exactly" : "FAIL: does not match the brief");
if (!pass) process.exit(1);

// Second check: the stretch goal — an expense shared by only two people.
const partial = calcBalances(people, [
  { description: "Taxi", amount: 600, paidBy: "Aman", sharedBy: ["Aman", "Riya"] },
]);
console.log("Stretch check:", JSON.stringify(partial.balances));
const stretchPass =
  partial.balances[0].balance === 300 &&
  partial.balances[1].balance === -300 &&
  partial.balances[2].balance === 0;
console.log(stretchPass ? "PASS: partial sharing works" : "FAIL: partial sharing broken");
if (!stretchPass) process.exit(1);
