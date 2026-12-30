const mongoose = require("mongoose");

let cached = globalThis.__dekoyMongoose;
if (!cached) {
  cached = { conn: null, promise: null };
  globalThis.__dekoyMongoose = cached;
}

function isDbConfigured() {
  return Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim().length > 0);
}

async function connectToDb() {
  if (!isDbConfigured()) {
    throw new Error("MONGODB_URI is not configured.");
  }
  if (cached.conn) return cached.conn;
  if (!cached.promise) {
    cached.promise = mongoose
      .connect(process.env.MONGODB_URI, {
        maxPoolSize: 10,
        minPoolSize: 0,
        serverSelectionTimeoutMS: 8000,
        bufferCommands: false,
      })
      .catch((err) => {
        cached.promise = null;
        throw err;
      });
  }
  cached.conn = await cached.promise;
  return cached.conn;
}

module.exports = { connectToDb, isDbConfigured };
