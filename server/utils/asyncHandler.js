// Wraps an async route handler so thrown errors reach the central
// error handler in app.js instead of crashing the request.
export default function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}
