import express from "express";
import cors from "cors";
import authRouter from "./routes/auth.js";
import groupsRouter from "./routes/groups.js";

const app = express();

// Week 4: CORS is restricted to the deployed frontend. CLIENT_URL holds
// the allowed origin(s) — one URL, or several separated by commas (no
// trailing slash). Local dev origins (Vite on 5173, preview on 4173) are
// always allowed so `npm run dev` keeps working without extra setup; any
// other website's browser requests are refused. Requests with no Origin
// header (curl, health checks, server-to-server) are allowed through —
// CORS only governs browsers.
const configuredOrigins = (process.env.CLIENT_URL || "")
  .split(",")
  .map((origin) => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);
// If CLIENT_URL is not set on the host yet, fall back to the known
// production frontend so deploying this change cannot lock the live app
// out. Setting CLIENT_URL replaces this default.
const allowedOrigins = new Set(
  configuredOrigins.length > 0
    ? configuredOrigins
    : ["https://splitease-divitpandey.vercel.app"]
);
const localDevOrigins = new Set([
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
]);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin) || localDevOrigins.has(origin)) {
        return callback(null, true);
      }
      // Not on the list: send no CORS headers, so the browser blocks the
      // calling site from reading the response.
      return callback(null, false);
    },
  })
);
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ status: "ok" }));

// Week 3: accounts (register/login) and user-owned groups. Expenses live
// inside groups now — the old /api/people and /api/expenses routes and the
// Person model are gone.
app.use("/api/auth", authRouter);
app.use("/api/groups", groupsRouter);

// Unknown route.
app.use((req, res) => res.status(404).json({ error: "Route not found." }));

// Central error handler. Mongoose validation / duplicate-key errors are
// client errors (400); everything else is a 500.
app.use((err, req, res, next) => {
  if (err?.name === "ValidationError") {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ error: messages.join(" ") });
  }
  if (err?.code === 11000) {
    return res
      .status(400)
      .json({ error: "An account with this email already exists. Please log in." });
  }
  console.error(err);
  return res
    .status(err?.status || 500)
    .json({ error: err?.message || "Server error." });
});

export default app;
