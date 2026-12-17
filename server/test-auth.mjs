// SplitEasy Week 3 auth tests — run with `node test-auth.mjs` inside server/.
// In-memory MongoDB, no Atlas needed. Checks the three auth tests:
// register returns token with no hash, wrong password 401,
// no token 401 / with token 200.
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

  // Test 1: register -> 201 with token and user, no password/hash anywhere.
  const reg = await call("POST", "/api/auth/register", {
    name: "Divit",
    email: "divit@test.com",
    password: "secret123",
  });
  check("register returns 201", reg.status === 201, `got ${reg.status}`);
  check("register returns a token", typeof reg.data?.token === "string" && reg.data.token.length > 0);
  check("register returns the user", reg.data?.user?.email === "divit@test.com");
  check(
    "register reply has no password/hash",
    !JSON.stringify(reg.data).includes("password") && !JSON.stringify(reg.data).includes("$2")
  );

  // Duplicate email -> 400.
  const dup = await call("POST", "/api/auth/register", {
    name: "Divit Again",
    email: "DIVIT@test.com",
    password: "secret123",
  });
  check("duplicate email rejected with 400", dup.status === 400, `got ${dup.status}`);

  // Test 2: wrong password -> 401.
  const wrong = await call("POST", "/api/auth/login", {
    email: "divit@test.com",
    password: "wrongpassword",
  });
  check("wrong password returns 401", wrong.status === 401, `got ${wrong.status}`);

  // Correct login -> 200 with token, no hash.
  const login = await call("POST", "/api/auth/login", {
    email: "divit@test.com",
    password: "secret123",
  });
  check("correct login returns 200", login.status === 200, `got ${login.status}`);
  check(
    "login reply has no password/hash",
    !JSON.stringify(login.data).includes("password") && !JSON.stringify(login.data).includes("$2")
  );

  // Test 3: /me without token -> 401; with token -> 200.
  const noToken = await call("GET", "/api/auth/me");
  check("me without token returns 401", noToken.status === 401, `got ${noToken.status}`);

  const me = await call("GET", "/api/auth/me", undefined, reg.data.token);
  check("me with token returns 200", me.status === 200, `got ${me.status}`);
  check("me returns the right user", me.data?.user?.email === "divit@test.com");

  const badToken = await call("GET", "/api/auth/me", undefined, "not-a-real-token");
  check("me with bad token returns 401", badToken.status === 401, `got ${badToken.status}`);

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
