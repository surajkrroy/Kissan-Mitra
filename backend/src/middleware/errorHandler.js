function notFound(req, res, _next) {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
}
function errorHandler(err, _req, res, _next) {
  if (res.headersSent) return;
  const status = Number(err.statusCode || err.status) || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ success: false, message: status >= 500 && process.env.NODE_ENV === "production" ? "Internal server error" : (err.message || "Internal server error") });
}
module.exports = { notFound, errorHandler };
