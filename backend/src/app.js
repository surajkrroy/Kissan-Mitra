const express = require("express");
const path = require("node:path");
const fs = require("node:fs");
const mongoose = require("mongoose");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const authRoutes = require("./modules/auth/auth.routes");
const catalogueRoutes = require("./modules/catalogue/catalogue.routes");
const orderRoutes = require("./modules/orders/order.routes");
const { notFound, errorHandler } = require("./middleware/errorHandler");

const app = express();
app.disable("x-powered-by");
const staging = process.env.KM_ENV === "staging";
if (staging) {
  app.use((_req, res, next) => {
    res.set("X-Robots-Tag", "noindex, nofollow");
    next();
  });
}
const serveFrontend = process.env.SERVE_FRONTEND === "true";
const frontend = path.resolve(__dirname, "../../frontend",
  process.env.KM_BOTH === "1" ? "node_modules/km-both-build" : "dist");
if (serveFrontend && !fs.existsSync(path.join(frontend, "index.html"))) {
  throw new Error("Build frontend/dist before enabling SERVE_FRONTEND");
}
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      ...(require("./modules/orders/razorpayTest").enabled() && {
          scriptSrc: ["'self'", "https://checkout.razorpay.com"],
          frameSrc: ["'self'", "https://api.razorpay.com", "https://checkout.razorpay.com"],
          connectSrc: ["'self'", "https://api.razorpay.com", "https://checkout.razorpay.com", "https://lumberjack.razorpay.com"],
        }),
      imgSrc: ["'self'", "data:", "https:"],
      upgradeInsecureRequests: process.env.NODE_ENV === "production" ? [] : null,
    },
  },
}));
app.use(cors({ origin: process.env.CLIENT_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:5173" }));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));
app.use("/api/v1/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 100, standardHeaders: true, legacyHeaders: false }));

if (!serveFrontend) {
  app.get("/", (_req, res) => res.json({ success: true, name: "Kissan-Mitra API", version: "1.0.0" }));
}

app.get(["/api/health", "/api/v1/health"], (_req, res) => {
  const connected = mongoose.connection.readyState === 1;
  res.set("Cache-Control", "no-store").status(connected ? 200 : 503).json({
    success: connected, api: "ok", ...(staging && { environment: "staging" }), database: connected ? "connected" : "disconnected",
    ...(staging && /^[0-9a-f]{40}$/i.test(process.env.RENDER_GIT_COMMIT || "") && { revision: process.env.RENDER_GIT_COMMIT.slice(0,12) }),
  });
});
app.use("/api/v1/mobile", require("./modules/auth/mobile").router);
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/mandi-prices", rateLimit({ windowMs: 60000, limit: 30, message: { message: "Please retry in a minute." } }), require("./modules/mandi/mandi.routes"));
app.use("/api/v1/products", catalogueRoutes);
app.use("/api/v1/orders", orderRoutes);
app.use("/api/v1/admin", require("./modules/admin/admin.routes"));
if (serveFrontend) {
  app.use("/api", notFound);
  app.use(express.static(frontend, { index: false }));
  app.get("/{*path}", (req, res, next) => {
    if (!req.accepts("html") || path.extname(req.path)) return next();
    res.set("Cache-Control", "no-cache").sendFile(path.join(frontend, "index.html"));
  });
}
app.use(notFound);
app.use(errorHandler);
module.exports = app;
