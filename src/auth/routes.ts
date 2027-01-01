import { Router } from "express";
import { pool } from "../db.js";
import { sendVerificationEmail } from "../mailer.js";
import { hashPassword, hashToken, newToken } from "./crypto.js";
import { registerSchema, verifyEmailSchema } from "./schemas.js";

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

authRouter.post("/verify-email", async (req, res) => {
  const { token } = verifyEmailSchema.parse(req.body);

  // Deleting the token makes it single-use.
  const result = await pool.query(
    `WITH t AS (
       DELETE FROM email_verification_tokens
       WHERE token_hash = $1 AND expires_at > now()
       RETURNING user_id
     )
     UPDATE users SET email_verified_at = now()
     FROM t WHERE users.id = t.user_id`,
    [hashToken(token)],
  );

  if (!result.rowCount) {
    res.status(400).json({ error: "Invalid or expired link" });
    return;
  }
  res.json({ message: "Email verified" });
});