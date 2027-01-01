import { env } from "../config/env.js";
import { createHash, randomBytes, scrypt, timingSafeEqual, createHmac, randomInt } from "node:crypto";

function derive(password: string, salt: Buffer): Promise<Buffer> {
  const options = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, options, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `${salt.toString("hex")}:${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [salt = "", key = ""] = stored.split(":");
  const actual = await derive(password, Buffer.from(salt, "hex"));
  const expected = Buffer.from(key, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export const newToken = () => randomBytes(32).toString("base64url");

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export const newCode = () => randomInt(1_000_000).toString().padStart(6, "0");

export const hashCode = (code: string) =>
  createHmac("sha256", env.OTP_SECRET).update(code).digest("hex");
