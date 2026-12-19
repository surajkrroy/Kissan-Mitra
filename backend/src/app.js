const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const authRoutes = require("./modules/auth/auth.routes");
const catalogueRoutes = require("./modules/catalogue/catalogue.routes");
const orderRoutes = require("./modules/orders/order.routes");
const { notFound, errorHandler } = require("./middleware/errorHandler");

const app = express();
app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:5173" }));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));
app.use("/api/v1/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 100, standardHeaders: true, legacyHeaders: false }));

app.get("/", (_req, res) => res.json({ success: true, name: "Kissan-Mitra API", version: "1.0.0" }));
app.get("/api/health", (_req, res) => res.json({ success: true, api: "ok", database: require("mongoose").connection.readyState === 1 ? "connected" : "disconnected" }));
app.get("/api/v1/health", (_req, res) => res.json({ success: true, api: "ok", database: require("mongoose").connection.readyState === 1 ? "connected" : "disconnected" }));
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/products", catalogueRoutes);
app.use("/api/v1/orders", orderRoutes);
app.use(notFound);
app.use(errorHandler);
module.exports = app;
