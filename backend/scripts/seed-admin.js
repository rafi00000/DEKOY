require("dotenv").config();
const bcrypt = require("bcryptjs");
const { connectToDb } = require("../src/db");
const { Admin } = require("../src/models");

async function main() {
  const email = (process.env.ADMIN_SEED_EMAIL || "").toLowerCase().trim();
  const password = process.env.ADMIN_SEED_PASSWORD || "";
  const name = process.env.ADMIN_SEED_NAME || "DEKOY Admin";

  if (!email || !password || password.length < 8) {
    console.error("Set ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD (min 8 chars) in backend/.env");
    process.exit(1);
  }

  await connectToDb();
  const passwordHash = await bcrypt.hash(password, 12);
  await Admin.findOneAndUpdate(
    { email },
    { $set: { email, name, passwordHash, role: "admin", isActive: true } },
    { upsert: true, new: true }
  );
  console.log(`Admin seeded: ${email}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
