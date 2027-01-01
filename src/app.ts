import express from "express";
import { pool } from "./db.js";
import { errorHandler } from "./errors.js";
import { authRouter } from "./auth/routes.js";

export const app = express();

app.disable("x-powered-by");
app.use(express.json({ limit: "10kb" }));

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/ready", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ready" });
  } catch {
    res.status(503).json({ status: "database unavailable" });
  }
});

app.use("/auth", authRouter);
app.use(errorHandler);

export default app;