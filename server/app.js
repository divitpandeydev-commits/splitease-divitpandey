import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import authRouter from "./routes/auth.js";
import groupsRouter from "./routes/groups.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";

const app = express();

// Behind Render's proxy, so rate limiting sees the real client IP.
app.set("trust proxy", 1);

// Security headers (helmet defaults) on every response.
app.use(helmet());

// CORS is restricted to the deployed frontend. CLIENT_URL holds the
// allowed origin(s) — one URL, or several separated by commas (no
// trailing slash). Local dev origins (Vite on 5173, preview on 4173) are
// always allowed so `npm run dev` keeps working without extra setup; any
// other website's browser requests get no CORS headers and are blocked
// by the browser. Requests with no Origin header (curl, health checks)
// pass through — CORS only governs browsers.
const configuredOrigins = (process.env.CLIENT_URL || "")
  .split(",")
  .map((origin) => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);
// If CLIENT_URL is not set on the host yet, fall back to the known
// production frontend so a deploy cannot lock the live app out.
// Setting CLIENT_URL replaces this default.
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
      return callback(null, false);
    },
  })
);

// JSON bodies only, with a size cap so oversized payloads are rejected.
app.use(express.json({ limit: "100kb" }));

app.get("/api/health", (req, res) =>
  res.json({ status: "ok", service: "spliteasy-server" })
);

// Auth endpoints are the brute-force target, so they get a strict limit;
// the rest of the API gets a generous one that normal use never hits.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many attempts. Please try again in a few minutes." },
});
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1000,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many requests. Please slow down." },
});

app.use("/api/auth", authLimiter, authRouter);
app.use("/api/groups", apiLimiter, groupsRouter);

app.use(notFound);
app.use(errorHandler);

export default app;
