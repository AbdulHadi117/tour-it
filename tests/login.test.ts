import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { app } from "../src/app.js";
import { pool } from "../src/db.js";

test("login with OTP", async (t) => {
  const email = `login-${Date.now()}@example.com`;
  const password = "password-123";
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
  const lastLog = () => String(log.mock.calls.at(-1)?.arguments[0]);

  await post("/register", { name: "Test", email, password });
  await post("/verify-email", { token: lastLog().split("token=")[1] });

  const login = async () => {
    const res = await post("/login", { email, password });
    const { challengeId } = (await res.json()) as { challengeId: string };
    const code = lastLog().split(": ")[1]!;
    const wrong = code === "000000" ? "111111" : "000000";
    return { challengeId, code, wrong };
  };
  const verify = async (challengeId: string, code: string) =>
    (await post("/verify-otp", { challengeId, code })).status;

  assert.equal((await post("/login", { email, password: "wrong" })).status, 401);

  const a = await login();
  assert.equal(await verify(a.challengeId, a.wrong), 401);
  assert.equal(await verify(a.challengeId, a.code), 200);
  assert.equal(await verify(a.challengeId, a.code), 401); // reused

  const b = await login();
  await pool.query("UPDATE login_challenges SET expires_at = now() WHERE id = $1", [b.challengeId]);
  assert.equal(await verify(b.challengeId, b.code), 401); // expired

  const c = await login();
  for (let i = 0; i < 5; i++) await verify(c.challengeId, c.wrong);
  assert.equal(await verify(c.challengeId, c.code), 401); // locked
});