require("dotenv").config({ quiet: true, path: require("node:path").join(__dirname, "../.env") });
const readline = require("node:readline/promises");
const { Writable } = require("node:stream");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { connectToDb } = require("../src/db");
const { Admin } = require("../src/models");

async function prompt() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error("Run this command in an interactive terminal.");
  }

  let hidden = false;
  const output = new Writable({
    write(chunk, encoding, done) {
      if (hidden) done();
      else process.stdout.write(chunk, encoding, done);
    },
  });
  const input = readline.createInterface({
    input: process.stdin, output, terminal: true, historySize: 0,
  });
  const abort = new AbortController();
  input.on("SIGINT", () => abort.abort());
  input.on("close", () => abort.abort());
  const question = (label) => input.question(label, { signal: abort.signal });

  async function passwordQuestion(label) {
    process.stdout.write(label);
    hidden = true;
    try {
      return await question("");
    } finally {
      hidden = false;
      process.stdout.write("\n");
    }
  }

  try {
    const email = (await question("Admin email: ")).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");

    const password = await passwordQuestion("New password (hidden): ");
    if (password.length < 8 || !password.trim() || bcrypt.truncates(password)) {
      throw new Error("Use at least 8 characters and at most 72 UTF-8 bytes.");
    }
    if (password !== await passwordQuestion("Confirm password (hidden): ")) {
      throw new Error("Passwords did not match.");
    }
    return { email, password };
  } finally {
    input.close();
  }
}

async function main() {
  let credentials;
  try {
    credentials = await prompt();
  } catch (error) {
    console.error(error.name === "AbortError" ? "Password reset cancelled." : error.message);
    process.exitCode = 1;
    return;
  }

  try {
    await connectToDb();
    const passwordHash = await bcrypt.hash(credentials.password, 12);
    const result = await Admin.updateOne(
      { email: credentials.email, role: "admin" },
      { $set: { passwordHash }, $inc: { sessionVersion: 1 } },
      { upsert: false },
    );
    if (!result.matchedCount) {
      console.error("No admin account matched that email.");
      process.exitCode = 1;
      return;
    }
    console.log("Admin password reset. Existing backend tokens were revoked.");
  } catch {
    console.error("Password reset failed. Check the backend database configuration and connectivity.");
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(() => {
  console.error("Password reset could not finish.");
  process.exitCode = 1;
});
