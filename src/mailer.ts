import { env } from "./config/env.js";

export async function sendVerificationEmail(email: string, token: string) {
  if (env.NODE_ENV === "production") throw new Error("Email provider not configured");
  console.log(`Verify ${email}: ${env.APP_URL}/verify-email?token=${token}`);
}

export async function sendLoginCode(email: string, code: string) {
  if (env.NODE_ENV === "production") throw new Error("Email provider not configured");
  console.log(`Login code for ${email}: ${code}`);
}