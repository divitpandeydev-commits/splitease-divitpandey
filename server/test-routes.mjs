// SplitEasy Week 2 route tests — run with `npm test` inside server/.
// Spins up an in-memory MongoDB (mongodb-memory-server), starts the Express
// app on a random port, and checks every route in the Week 2 brief plus the
// validation rules and the brief's balance example. No Atlas account needed.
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

  async function call(method, path, body) {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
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

  try {
    // 1. GET /api/people — empty to start. 200
    let r = await call("GET", "/api/people");
    check("GET /api/people returns 200 and an empty list", r.status === 200 && Array.isArray(r.data) && r.data.length === 0, JSON.stringify(r));

    // 2. POST /api/people — Aman. 201
    r = await call("POST", "/api/people", { name: "Aman" });
    check("POST /api/people Aman returns 201", r.status === 201 && r.data.name === "Aman", JSON.stringify(r));
    const amanId = r.data._id;

    // 3. POST duplicate person — 400
    r = await call("POST", "/api/people", { name: "Aman" });
    check("POST duplicate person returns 400", r.status === 400 && typeof r.data.error === "string", JSON.stringify(r));
    r = await call("POST", "/api/people", { name: "aman" });
    check("POST duplicate person (different case) returns 400", r.status === 400, JSON.stringify(r));

    // 4. POST person with no name — 400
    r = await call("POST", "/api/people", { name: "   " });
    check("POST person with blank name returns 400", r.status === 400, JSON.stringify(r));

    // 5. Add Riya and Karan. 201
    r = await call("POST", "/api/people", { name: "Riya" });
    check("POST /api/people Riya returns 201", r.status === 201, JSON.stringify(r));
    const riyaId = r.data._id;
    r = await call("POST", "/api/people", { name: "Karan" });
    check("POST /api/people Karan returns 201", r.status === 201, JSON.stringify(r));
    const karanId = r.data._id;

    // 6. POST /api/expenses — Dinner 900 by Aman. 201
    r = await call("POST", "/api/expenses", { description: "Dinner", amount: 900, paidBy: "Aman" });
    check("POST /api/expenses Dinner 900 Aman returns 201", r.status === 201 && r.data.amount === 900, JSON.stringify(r));
    const dinnerId = r.data._id;
    check("New expense defaults sharedBy to all three people", Array.isArray(r.data.sharedBy) && r.data.sharedBy.length === 3, JSON.stringify(r.data.sharedBy));

    // 7. POST /api/expenses — Snacks 300 by Riya. 201
    r = await call("POST", "/api/expenses", { description: "Snacks", amount: 300, paidBy: "Riya" });
    check("POST /api/expenses Snacks 300 Riya returns 201", r.status === 201, JSON.stringify(r));
    const snacksId = r.data._id;

    // 8. Validation: missing description — 400
    r = await call("POST", "/api/expenses", { amount: 100, paidBy: "Aman" });
    check("POST expense with no description returns 400", r.status === 400, JSON.stringify(r));

    // 9. Validation: amount 0 — 400
    r = await call("POST", "/api/expenses", { description: "Tea", amount: 0, paidBy: "Aman" });
    check("POST expense with amount 0 returns 400", r.status === 400, JSON.stringify(r));

    // 10. Validation: negative amount — 400
    r = await call("POST", "/api/expenses", { description: "Tea", amount: -50, paidBy: "Aman" });
    check("POST expense with negative amount returns 400", r.status === 400, JSON.stringify(r));

    // 11. Validation: unknown person — 400
    r = await call("POST", "/api/expenses", { description: "Tea", amount: 50, paidBy: "Nobody" });
    check("POST expense with unknown paidBy returns 400", r.status === 400, JSON.stringify(r));

    // 12. GET /api/expenses — newest first. 200
    r = await call("GET", "/api/expenses");
    check("GET /api/expenses returns 200 with 2 expenses, newest first", r.status === 200 && r.data.length === 2 && r.data[0]._id === snacksId, JSON.stringify(r.data?.map((e) => e.description)));

    // 13. Brief example balances, computed from the API data:
    // Aman 900 + Riya 300, Karan 0 -> total 1200, share 400 each ->
    // Aman owed 500, Riya owes 100, Karan owes 400.
    const people = (await call("GET", "/api/people")).data.map((p) => p.name);
    const expenses = (await call("GET", "/api/expenses")).data;
    const total = expenses.reduce((s, e) => s + e.amount, 0);
    const balances = people.map((name) => {
      const paid = expenses.filter((e) => e.paidBy === name).reduce((s, e) => s + e.amount, 0);
      const share = expenses.reduce((s, e) => {
        const sharedBy = e.sharedBy && e.sharedBy.length > 0 ? e.sharedBy : people;
        return sharedBy.includes(name) ? s + e.amount / sharedBy.length : s;
      }, 0);
      return { name, paid, share, balance: paid - share };
    });
    check("Brief example: total is 1200", total === 1200, `total=${total}`);
    check("Brief example: Aman balance is +500 (owed)", balances.find((b) => b.name === "Aman")?.balance === 500, JSON.stringify(balances));
    check("Brief example: Riya balance is -100 (owes)", balances.find((b) => b.name === "Riya")?.balance === -100, JSON.stringify(balances));
    check("Brief example: Karan balance is -400 (owes)", balances.find((b) => b.name === "Karan")?.balance === -400, JSON.stringify(balances));

    // 14. PUT /api/expenses/:id — edit Snacks 300 -> 350. 200
    r = await call("PUT", `/api/expenses/${snacksId}`, { amount: 350 });
    check("PUT /api/expenses edits amount and returns 200", r.status === 200 && r.data.amount === 350, JSON.stringify(r));

    // 15. PUT with bad amount — 400
    r = await call("PUT", `/api/expenses/${snacksId}`, { amount: 0 });
    check("PUT expense with amount 0 returns 400", r.status === 400, JSON.stringify(r));

    // 16. PUT unknown id — 404
    r = await call("PUT", "/api/expenses/000000000000000000000000", { amount: 10 });
    check("PUT unknown expense id returns 404", r.status === 404, JSON.stringify(r));

    // 17. DELETE /api/expenses/:id — delete Dinner. 200
    r = await call("DELETE", `/api/expenses/${dinnerId}`);
    check("DELETE /api/expenses returns 200", r.status === 200, JSON.stringify(r));
    r = await call("GET", "/api/expenses");
    check("After delete, 1 expense remains", r.data.length === 1, JSON.stringify(r.data?.length));

    // 18. DELETE unknown expense — 404
    r = await call("DELETE", "/api/expenses/000000000000000000000000");
    check("DELETE unknown expense id returns 404", r.status === 404, JSON.stringify(r));

    // 19. DELETE /api/people/:id — delete Riya, and her expenses go too. 200
    r = await call("DELETE", `/api/people/${riyaId}`);
    check("DELETE /api/people Riya returns 200", r.status === 200, JSON.stringify(r));
    r = await call("GET", "/api/expenses");
    check("Deleting Riya also deleted her expense", r.data.length === 0, JSON.stringify(r.data?.length));
    r = await call("GET", "/api/people");
    check("After delete, 2 people remain (Aman, Karan)", r.data.length === 2, JSON.stringify(r.data?.map((p) => p.name)));

    // 20. DELETE unknown person — 404
    r = await call("DELETE", "/api/people/000000000000000000000000");
    check("DELETE unknown person id returns 404", r.status === 404, JSON.stringify(r));

    // 21. Data survives a fresh read (persistence through the database).
    r = await call("GET", "/api/people");
    check("People still there on a fresh read", r.status === 200 && r.data.some((p) => p._id === amanId) && r.data.some((p) => p._id === karanId), JSON.stringify(r.data?.length));
  } finally {
    server.close();
    await mongoose.disconnect();
    await mongod.stop();
  }

  console.log(`\n${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Test run crashed:", err);
  process.exit(1);
});
