require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("./src/config/db");

async function startServer() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 || process.env.JWT_SECRET.startsWith("replace_with_")) {
    throw new Error("JWT_SECRET must be set to a random secret of at least 32 characters");
  }
  await connectDB();
  // Helmet uses the connected database to decide whether to allow test checkout.
  const app = require("./src/app");
  const port = Number(process.env.PORT || 5000);
  const server = app.listen(port, () => console.log(`Kissan-Mitra API listening on port ${port}`));
  const shutdown = async () => {
    server.close(async () => { await mongoose.disconnect(); process.exit(0); });
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
startServer().catch((error) => { console.error("Startup failed:", error.message); process.exit(1); });
