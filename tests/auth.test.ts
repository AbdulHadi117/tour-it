import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { app } from "../src/app.js";
import { pool } from "../src/db.js";

test("register, then verify once", async (t) => {
  const email = `test-${Date.now()}@example.com`;
  const log = t.mock.method(console, "log", () => {});
  const server = app.listen(0);
  await once(server, "listening");
  t.after(async () => {
    server.close();
    await pool.query("DELETE FROM users WHERE email = $1", [email]);
    await pool.end();
  });

  const { port } = server.address() as AddressInfo;
  const post = (path: string, body: object) =>
    fetch(`http://localhost:${port}/auth${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  assert.equal((await post("/register", { name: "x", email: "bad", password: "1" })).status, 400);

  const res = await post("/register", { name: "Test", email, password: "password-123" });
  assert.equal(res.status, 202);

  const token = String(log.mock.calls[0]?.arguments[0]).split("token=")[1];
  assert.ok(token);

  assert.equal((await post("/verify-email", { token })).status, 200);
  assert.equal((await post("/verify-email", { token })).status, 400);
});