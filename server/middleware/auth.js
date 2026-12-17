import jwt from "jsonwebtoken";
import User from "../models/User.js";

// Put this in front of every route that needs a logged-in user.
// Reads "Authorization: Bearer <token>", verifies it, and sets req.user.
// Missing or bad token -> 401 (the brief's rule).
export default async function auth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: "Login required." });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.id);
    if (!user) {
      return res.status(401).json({ error: "Login required." });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: "Session expired. Please log in again." });
  }
}
