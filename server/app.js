import express from "express";
import cors from "cors";
import peopleRouter from "./routes/people.js";
import expensesRouter from "./routes/expenses.js";
import authRouter from "./routes/auth.js";

const app = express();

// CORS first, then JSON body parsing — both before the routes.
app.use(cors());
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ status: "ok" }));

app.use("/api/auth", authRouter);
app.use("/api/people", peopleRouter);
app.use("/api/expenses", expensesRouter);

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
    return res.status(400).json({ error: "That person is already in the group." });
  }
  console.error(err);
  return res
    .status(err?.status || 500)
    .json({ error: err?.message || "Server error." });
});

export default app;
