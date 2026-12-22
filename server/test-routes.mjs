// SplitEasy Week 3 group + expense tests — run with `npm test` inside
// server/ (it also runs test-auth.mjs first).
// Spins up an in-memory MongoDB (mongodb-memory-server), starts the Express
// app on a random port, and checks the Week 3 brief: user-owned groups,
// expenses inside groups, and the two-account privacy test — user B must
// never see or touch user A's group. No Atlas account needed.
process.env.JWT_SECRET = "test-secret-for-local-tests-only";

import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import app from "./app.js";

let passed = 0;
let failed = 0;

function check(name, condition, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`PASS: ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL: ${name} ${detail}`);
  }
}

async function main() {
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  async function call(method, path, body, token) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { status: res.status, data };
  }

  // Two accounts for the privacy test.
  const userA = (
    await call("POST", "/api/auth/register", {
      name: "User A",
      email: "a@test.com",
      password: "secret123",
    })
  ).data;
  const userB = (
    await call("POST", "/api/auth/register", {
      name: "User B",
      email: "b@test.com",
      password: "secret123",
    })
  ).data;
  check("both test accounts registered", Boolean(userA?.token && userB?.token));

  // --- No token: every group route is 401 ---
  check(
    "GET /api/groups without token returns 401",
    (await call("GET", "/api/groups")).status === 401
  );
  check(
    "POST /api/groups without token returns 401",
    (await call("POST", "/api/groups", { name: "X", members: ["A", "B"] }))
      .status === 401
  );

  // --- Group validation ---
  check(
    "group with 1 member returns 400",
    (
      await call(
        "POST",
        "/api/groups",
        { name: "Solo", members: ["Aman"] },
        userA.token
      )
    ).status === 400
  );
  check(
    "group with 7 members returns 400",
    (
      await call(
        "POST",
        "/api/groups",
        {
          name: "Crowd",
          members: ["A", "B", "C", "D", "E", "F", "G"],
        },
        userA.token
      )
    ).status === 400
  );
  check(
    "group with duplicate member names returns 400",
    (
      await call(
        "POST",
        "/api/groups",
        { name: "Dup", members: ["Aman", "aman"] },
        userA.token
      )
    ).status === 400
  );
  check(
    "group with empty name returns 400",
    (
      await call(
        "POST",
        "/api/groups",
        { name: "  ", members: ["Aman", "Riya"] },
        userA.token
      )
    ).status === 400
  );
  check(
    "group with empty member name returns 400",
    (
      await call(
        "POST",
        "/api/groups",
        { name: "Blank", members: ["Aman", " "] },
        userA.token
      )
    ).status === 400
  );

  // --- User A creates a group and expenses (the brief's example) ---
  const groupRes = await call(
    "POST",
    "/api/groups",
    { name: "Flat Rent", members: ["Aman", "Riya", "Karan"] },
    userA.token
  );
  check("create group returns 201", groupRes.status === 201, `got ${groupRes.status}`);
  const group = groupRes.data;
  check(
    "created group keeps its members",
    JSON.stringify(group.members) === JSON.stringify(["Aman", "Riya", "Karan"])
  );

  const listA = await call("GET", "/api/groups", undefined, userA.token);
  check(
    "user A lists exactly their one group",
    listA.status === 200 && listA.data.length === 1 && listA.data[0]._id === group._id
  );

  const dinner = await call(
    "POST",
    `/api/groups/${group._id}/expenses`,
    { description: "Dinner", amount: 900, paidBy: "Aman" },
    userA.token
  );
  check("add expense returns 201", dinner.status === 201, `got ${dinner.status}`);
  check(
    "expense with no sharedBy defaults to all members",
    JSON.stringify(dinner.data.sharedBy) ===
      JSON.stringify(["Aman", "Riya", "Karan"])
  );

  const snacks = await call(
    "POST",
    `/api/groups/${group._id}/expenses`,
    { description: "Snacks", amount: 300, paidBy: "Riya" },
    userA.token
  );
  check("second expense returns 201", snacks.status === 201);

  const expensesA = await call(
    "GET",
    `/api/groups/${group._id}/expenses`,
    undefined,
    userA.token
  );
  check(
    "expenses listed newest first",
    expensesA.status === 200 &&
      expensesA.data.length === 2 &&
      expensesA.data[0].description === "Snacks" &&
      expensesA.data[1].description === "Dinner"
  );

  // --- Expense validation ---
  check(
    "paidBy non-member returns 400",
    (
      await call(
        "POST",
        `/api/groups/${group._id}/expenses`,
        { description: "Taxi", amount: 200, paidBy: "Stranger" },
        userA.token
      )
    ).status === 400
  );
  check(
    "sharedBy non-member returns 400",
    (
      await call(
        "POST",
        `/api/groups/${group._id}/expenses`,
        {
          description: "Taxi",
          amount: 200,
          paidBy: "Aman",
          sharedBy: ["Aman", "Stranger"],
        },
        userA.token
      )
    ).status === 400
  );
  check(
    "amount 0 returns 400",
    (
      await call(
        "POST",
        `/api/groups/${group._id}/expenses`,
        { description: "Free", amount: 0, paidBy: "Aman" },
        userA.token
      )
    ).status === 400
  );
  check(
    "missing description returns 400",
    (
      await call(
        "POST",
        `/api/groups/${group._id}/expenses`,
        { amount: 100, paidBy: "Aman" },
        userA.token
      )
    ).status === 400
  );

  // --- Edit and delete an expense ---
  const edited = await call(
    "PUT",
    `/api/groups/${group._id}/expenses/${snacks.data._id}`,
    { amount: 360 },
    userA.token
  );
  check(
    "edit expense returns 200 with the new amount",
    edited.status === 200 && edited.data.amount === 360
  );
  check(
    "edit with paidBy non-member returns 400",
    (
      await call(
        "PUT",
        `/api/groups/${group._id}/expenses/${snacks.data._id}`,
        { paidBy: "Stranger" },
        userA.token
      )
    ).status === 400
  );
  // Put the amount back so the brief example below still holds.
  await call(
    "PUT",
    `/api/groups/${group._id}/expenses/${snacks.data._id}`,
    { amount: 300 },
    userA.token
  );

  // Brief example: Aman 900 + Riya 300, Karan 0 -> total 1,200,
  // share 400 each -> Aman owed 500, Riya owes 100, Karan owes 400.
  const finalExpenses = (
    await call("GET", `/api/groups/${group._id}/expenses`, undefined, userA.token)
  ).data;
  const total = finalExpenses.reduce((sum, x) => sum + x.amount, 0);
  const paidBy = (name) =>
    finalExpenses
      .filter((x) => x.paidBy === name)
      .reduce((sum, x) => sum + x.amount, 0);
  const share = total / group.members.length;
  check(
    "brief example balances (Aman +500, Riya -100, Karan -400)",
    total === 1200 &&
      paidBy("Aman") - share === 500 &&
      paidBy("Riya") - share === -100 &&
      paidBy("Karan") - share === -400
  );

  // --- TWO-ACCOUNT PRIVACY TEST (required by the brief) ---
  const listB = await call("GET", "/api/groups", undefined, userB.token);
  check(
    "privacy: user B sees none of user A's groups",
    listB.status === 200 && listB.data.length === 0
  );
  check(
    "privacy: user B reading A's expenses gets 404",
    (
      await call("GET", `/api/groups/${group._id}/expenses`, undefined, userB.token)
    ).status === 404
  );
  check(
    "privacy: user B adding an expense to A's group gets 404",
    (
      await call(
        "POST",
        `/api/groups/${group._id}/expenses`,
        { description: "Sneaky", amount: 1, paidBy: "Aman" },
        userB.token
      )
    ).status === 404
  );
  check(
    "privacy: user B editing A's expense gets 404",
    (
      await call(
        "PUT",
        `/api/groups/${group._id}/expenses/${dinner.data._id}`,
        { amount: 1 },
        userB.token
      )
    ).status === 404
  );
  check(
    "privacy: user B deleting A's expense gets 404",
    (
      await call(
        "DELETE",
        `/api/groups/${group._id}/expenses/${dinner.data._id}`,
        undefined,
        userB.token
      )
    ).status === 404
  );
  check(
    "privacy: user B deleting A's group gets 404",
    (await call("DELETE", `/api/groups/${group._id}`, undefined, userB.token))
      .status === 404
  );
  check(
    "privacy: no token on A's expenses gets 401",
    (await call("GET", `/api/groups/${group._id}/expenses`)).status === 401
  );

  // A's data is untouched by B's attempts.
  const afterB = await call(
    "GET",
    `/api/groups/${group._id}/expenses`,
    undefined,
    userA.token
  );
  check(
    "privacy: A's expenses unchanged after B's attempts",
    afterB.data.length === 2 &&
      afterB.data.reduce((sum, x) => sum + x.amount, 0) === 1200
  );

  // --- Week 4: settle up (GET /api/groups/:id/settlements) ---
  // Brief example: Aman paid 900, Riya 300, Karan 0; share 400 each, so
  // Karan pays Aman 400 and Riya pays Aman 100.
  const settle = await call(
    "GET",
    `/api/groups/${group._id}/settlements`,
    undefined,
    userA.token
  );
  check(
    "settlements: owner gets 200 with correct total and share",
    settle.status === 200 &&
      settle.data.total === 1200 &&
      settle.data.sharePerPerson === 400,
    `got ${settle.status} ${JSON.stringify(settle.data)}`
  );
  check(
    "settlements: payments are Karan->Aman 400 and Riya->Aman 100",
    JSON.stringify(settle.data.payments) ===
      JSON.stringify([
        { from: "Karan", to: "Aman", amount: 400 },
        { from: "Riya", to: "Aman", amount: 100 },
      ]),
    `got ${JSON.stringify(settle.data.payments)}`
  );
  check(
    "privacy: user B reading A's settlements gets 404",
    (
      await call(
        "GET",
        `/api/groups/${group._id}/settlements`,
        undefined,
        userB.token
      )
    ).status === 404
  );
  check(
    "settlements: no token gets 401",
    (await call("GET", `/api/groups/${group._id}/settlements`)).status === 401
  );
  check(
    "settlements: malformed group id gets 404",
    (
      await call(
        "GET",
        "/api/groups/not-an-id/settlements",
        undefined,
        userA.token
      )
    ).status === 404
  );

  // --- Delete expense, then delete group (expenses go with it) ---
  const delExpense = await call(
    "DELETE",
    `/api/groups/${group._id}/expenses/${snacks.data._id}`,
    undefined,
    userA.token
  );
  check("delete expense returns 200", delExpense.status === 200);
  check(
    "deleting the same expense again returns 404",
    (
      await call(
        "DELETE",
        `/api/groups/${group._id}/expenses/${snacks.data._id}`,
        undefined,
        userA.token
      )
    ).status === 404
  );

  const delGroup = await call(
    "DELETE",
    `/api/groups/${group._id}`,
    undefined,
    userA.token
  );
  check("delete group returns 200", delGroup.status === 200);

  const listAfterDelete = await call("GET", "/api/groups", undefined, userA.token);
  check(
    "group is gone from A's list after delete",
    listAfterDelete.data.length === 0
  );
  check(
    "deleted group's expenses return 404",
    (
      await call("GET", `/api/groups/${group._id}/expenses`, undefined, userA.token)
    ).status === 404
  );
  // Direct database check: no orphan expenses left behind.
  const orphans = await mongoose.connection
    .collection("expenses")
    .countDocuments({ group: new mongoose.Types.ObjectId(group._id) });
  check("deleting a group deletes its expenses in the database", orphans === 0);

  // Unknown / malformed ids are 404, never 500.
  check(
    "unknown group id returns 404",
    (
      await call(
        "GET",
        "/api/groups/507f1f77bcf86cd799439011/expenses",
        undefined,
        userA.token
      )
    ).status === 404
  );
  check(
    "malformed group id returns 404",
    (await call("GET", "/api/groups/not-an-id/expenses", undefined, userA.token))
      .status === 404
  );


  // --- Advanced upgrade: categories, unequal splits, settle history,
  // activity feed, CSV export (fresh group so earlier checks stay valid) ---
  const advGroup = (
    await call(
      "POST",
      "/api/groups",
      { name: "Trip", members: ["Aman", "Riya", "Karan"] },
      userA.token
    )
  ).data;
  const advId = advGroup._id;

  const pct = await call(
    "POST",
    `/api/groups/${advId}/expenses`,
    {
      description: "Hotel", amount: 1000, paidBy: "Aman",
      category: "travel", notes: "2 nights",
      splitType: "percentage",
      splitDetails: [
        { name: "Aman", value: 50 },
        { name: "Riya", value: 30 },
        { name: "Karan", value: 20 },
      ],
    },
    userA.token
  );
  check(
    "advanced: percentage-split expense with category/notes saved",
    pct.status === 201 && pct.data.category === "travel" && pct.data.notes === "2 nights",
    `got ${pct.status} ${JSON.stringify(pct.data)}`
  );
  check(
    "advanced: percentages not adding to 100 return 400",
    (
      await call(
        "POST",
        `/api/groups/${advId}/expenses`,
        {
          description: "Bad", amount: 100, paidBy: "Aman",
          splitType: "percentage",
          splitDetails: [{ name: "Aman", value: 60 }, { name: "Riya", value: 30 }],
        },
        userA.token
      )
    ).status === 400
  );
  check(
    "advanced: exact amounts not adding to total return 400",
    (
      await call(
        "POST",
        `/api/groups/${advId}/expenses`,
        {
          description: "Bad", amount: 100, paidBy: "Aman",
          splitType: "exact",
          splitDetails: [{ name: "Aman", value: 60 }, { name: "Riya", value: 30 }],
        },
        userA.token
      )
    ).status === 400
  );
  check(
    "advanced: unknown category returns 400",
    (
      await call(
        "POST",
        `/api/groups/${advId}/expenses`,
        { description: "Bad", amount: 100, paidBy: "Aman", category: "luxury" },
        userA.token
      )
    ).status === 400
  );

  const advSettle = await call("GET", `/api/groups/${advId}/settlements`, undefined, userA.token);
  check(
    "advanced: unequal split payments Riya->Aman 300, Karan->Aman 200",
    JSON.stringify(advSettle.data.payments) ===
      JSON.stringify([
        { from: "Riya", to: "Aman", amount: 300 },
        { from: "Karan", to: "Aman", amount: 200 },
      ]),
    `got ${JSON.stringify(advSettle.data.payments)}`
  );

  const payRes = await call(
    "POST",
    `/api/groups/${advId}/settlements/pay`,
    { from: "Riya", to: "Aman", amount: 300 },
    userA.token
  );
  check("advanced: mark settlement paid returns 201", payRes.status === 201);
  const afterPay = await call("GET", `/api/groups/${advId}/settlements`, undefined, userA.token);
  check(
    "advanced: paid settlement leaves only Karan->Aman 200",
    JSON.stringify(afterPay.data.payments) ===
      JSON.stringify([{ from: "Karan", to: "Aman", amount: 200 }]),
    `got ${JSON.stringify(afterPay.data.payments)}`
  );
  const history = await call(
    "GET",
    `/api/groups/${advId}/settlements/history`,
    undefined,
    userA.token
  );
  check(
    "advanced: settlement history has the paid entry",
    history.status === 200 && history.data.length === 1 && history.data[0].amount === 300
  );
  check(
    "privacy: user B marking A's settlement paid gets 404",
    (
      await call(
        "POST",
        `/api/groups/${advId}/settlements/pay`,
        { from: "Karan", to: "Aman", amount: 200 },
        userB.token
      )
    ).status === 404
  );

  const activity = await call("GET", `/api/groups/${advId}/activity`, undefined, userA.token);
  check(
    "advanced: activity feed records group, expense and settlement",
    activity.status === 200 &&
      activity.data.some((a) => a.type === "group_created") &&
      activity.data.some((a) => a.type === "expense_added") &&
      activity.data.some((a) => a.type === "settlement_paid"),
    `got ${JSON.stringify(activity.data?.map((a) => a.type))}`
  );

  // CSV export needs the raw body, so fetch directly instead of call().
  const csvRes = await fetch(`${base}/api/groups/${advId}/export.csv`, {
    headers: { Authorization: `Bearer ${userA.token}` },
  });
  const csvText = await csvRes.text();
  check(
    "advanced: CSV export contains expenses and remaining payment",
    csvRes.status === 200 &&
      csvText.includes("Hotel") &&
      csvText.includes("Karan") &&
      csvText.includes("Remaining payments"),
    `got ${csvRes.status}`
  );
  check(
    "privacy: user B exporting A's group gets 404",
    (
      await fetch(`${base}/api/groups/${advId}/export.csv`, {
        headers: { Authorization: `Bearer ${userB.token}` },
      })
    ).status === 404
  );

  console.log(`\n${passed} passed, ${failed} failed`);
  server.close();
  await mongoose.disconnect();
  await mongod.stop();
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
