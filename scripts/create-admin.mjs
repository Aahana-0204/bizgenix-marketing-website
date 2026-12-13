import { hash } from "bcryptjs";
import mongoose from "mongoose";
import { ensureMongoIndexes } from "../src/infrastructure/mongodb/models.ts";

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
if (
  !process.env.MONGODB_URI ||
  !email ||
  !password ||
  !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
  password.length < 12 ||
  Buffer.byteLength(password) > 72
)
  throw new Error(
    "Set MONGODB_URI, ADMIN_EMAIL and ADMIN_PASSWORD (12 characters minimum, 72 bytes maximum).",
  );
const connection = await mongoose
  .createConnection(process.env.MONGODB_URI, {
    autoIndex: false,
    serverSelectionTimeoutMS: 10000,
  })
  .asPromise();
try {
  const { AdminUser } = await ensureMongoIndexes(connection);
  const passwordHash = await hash(password, 12);
  await AdminUser.findOneAndUpdate(
    { email },
    { $set: { passwordHash, isActive: true }, $inc: { tokenVersion: 1 } },
    { upsert: true, runValidators: true },
  );
  console.log(
    "Admin account saved. Existing sessions for this account are revoked.",
  );
} finally {
  await connection.close();
}
