import { Router } from "express";
import { pool } from "../db.js";
import { sendVerificationEmail } from "../mailer.js";
import { hashPassword, hashToken, newToken } from "./crypto.js";
import { registerSchema } from "./schemas.js";

export const authRouter = Router();

authRouter.post("/register", async (req, res) => {
  const { name, email, password } = registerSchema.parse(req.body);
  const passwordHash = await hashPassword(password);
  const token = newToken();

  // One statement, so the user and token are saved together.
  // A verified email returns no row and gets no new token.
  const result = await pool.query(
    `WITH u AS (
       INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
       ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
       WHERE users.email_verified_at IS NULL
       RETURNING id
     )
     INSERT INTO email_verification_tokens (token_hash, user_id, expires_at)
     SELECT $4, id, now() + interval '24 hours' FROM u`,
    [name, email, passwordHash, hashToken(token)],
  );

  if (result.rowCount) await sendVerificationEmail(email, token);

  // Same reply either way, so it doesn't reveal who has an account.
  res.status(202).json({ message: "Check your email to continue" });
});