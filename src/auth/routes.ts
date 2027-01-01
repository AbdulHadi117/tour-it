import { Router } from "express";
import { pool } from "../db.js";
import { sendLoginCode, sendVerificationEmail } from "../mailer.js";
import { hashCode, hashPassword, hashToken, newCode, newToken, verifyPassword } from "./crypto.js";
import { loginSchema, registerSchema, verifyEmailSchema, verifyOtpSchema } from "./schemas.js";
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

// Checked for unknown emails, so response time doesn't reveal accounts.
const dummyHash = await hashPassword("dummy-password");

authRouter.post("/login", async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const { rows } = await pool.query(
    "SELECT id, password_hash, email_verified_at FROM users WHERE email = $1",
    [email],
  );
  const user = rows[0];
  const valid = await verifyPassword(password, user?.password_hash ?? dummyHash);

  if (!user || !valid) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }
  if (!user.email_verified_at) {
    res.status(403).json({ error: "Verify your email first" });
    return;
  }

  const code = newCode();
  const challenge = await pool.query(
    `INSERT INTO login_challenges (user_id, code_hash, expires_at)
     VALUES ($1, $2, now() + interval '10 minutes')
     ON CONFLICT (user_id) DO UPDATE
     SET id = gen_random_uuid(), code_hash = EXCLUDED.code_hash,
         attempts = 0, expires_at = EXCLUDED.expires_at
     RETURNING id`,
    [user.id, hashCode(code)],
  );

  await sendLoginCode(email, code);
  res.json({ challengeId: challenge.rows[0].id });
});

authRouter.post("/verify-otp", async (req, res) => {
  const { challengeId, code } = verifyOtpSchema.parse(req.body);

  // Count the attempt first, so parallel requests can't exceed the limit.
  const attempt = await pool.query(
    `UPDATE login_challenges SET attempts = attempts + 1
     WHERE id = $1 AND attempts < 5 AND expires_at > now()`,
    [challengeId],
  );
  // Deleting the challenge makes the code single-use.
  const result = attempt.rowCount
    ? await pool.query("DELETE FROM login_challenges WHERE id = $1 AND code_hash = $2", [
        challengeId,
        hashCode(code),
      ])
    : null;

  if (!result?.rowCount) {
    res.status(401).json({ error: "Invalid or expired code" });
    return;
  }
  res.json({ message: "Code verified" });
});