import { createHash, randomBytes, scrypt } from "node:crypto";

export function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const options = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, options, (err, key) => {
      if (err) reject(err);
      else resolve(`${salt.toString("hex")}:${key.toString("hex")}`);
    });
  });
}

export const newToken = () => randomBytes(32).toString("base64url");

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");