import { readdir, readFile } from "node:fs/promises";
import { pool } from "./db.js";

const client = await pool.connect();
try {
  await client.query("CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY)");

  for (const name of (await readdir("migrations")).sort()) {
    const done = await client.query("SELECT 1 FROM migrations WHERE name = $1", [name]);
    if (done.rowCount) continue;

    await client.query("BEGIN");
    await client.query(await readFile(`migrations/${name}`, "utf8"));
    await client.query("INSERT INTO migrations (name) VALUES ($1)", [name]);
    await client.query("COMMIT");
    console.log(`Applied ${name}`);
  }
} catch (err) {
  await client.query("ROLLBACK");
  throw err;
} finally {
  client.release();
  await pool.end();
}