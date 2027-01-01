import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  DATABASE_URL: z.string().min(1),
  APP_URL: z.string().default("http://localhost:5173"),
  OTP_SECRET: z.string().min(32),
});

export const env = schema.parse(process.env);