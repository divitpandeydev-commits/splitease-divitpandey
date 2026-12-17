import express from "express";
import cors from "cors";
import authRouter from "./routes/auth.js";
import groupsRouter from "./routes/groups.js";

const app = express();

// CORS first, then JSON body parsing — both before the routes.
app.use(cors());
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
