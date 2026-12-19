const mongoose = require("mongoose");
async function connectDB() {
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is missing; configure backend/.env");
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  const topology = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!topology.setName && topology.msg !== "isdbgrid") {
    await mongoose.disconnect();
    throw new Error("Orders require a MongoDB replica set or sharded cluster. Check MONGO_URI.");
  }
  console.log(`MongoDB connected: ${mongoose.connection.name}`);
  mongoose.connection.on("error", (error) => console.error("MongoDB connection error:", error.message));
}
module.exports = connectDB;
