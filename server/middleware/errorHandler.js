// Centralised error handling: every API error leaves in the same shape,
// { error: "human-readable message" }, with a correct HTTP status.
// Mongoose validation and duplicate-key errors are client errors (400);
// anything unexpected is a 500 and logged server-side only.

export function notFound(req, res) {
  res.status(404).json({ error: "Route not found." });
}

// Express identifies error middleware by its four arguments.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err?.name === "ValidationError") {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ error: messages.join(" ") });
  }
  if (err?.code === 11000) {
    return res
      .status(400)
      .json({ error: "An account with this email already exists. Please log in." });
  }
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Request body is not valid JSON." });
  }
  console.error(err);
  return res
    .status(err?.status || 500)
    .json({ error: err?.status ? err.message : "Server error." });
}
