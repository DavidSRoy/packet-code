// Reads the local D1 that `wrangler dev` writes to, so end-to-end tests can check stored history.
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const API_DIR = fileURLToPath(new URL("..", import.meta.url));

/** Rows of one SQL statement against the local packet-history database. */
export async function d1(sql) {
  const { stdout } = await run("npx", ["wrangler", "d1", "execute", "packet-history", "--local", "--json", "--command", sql],
    { cwd: API_DIR, maxBuffer: 64 * 1024 * 1024 });
  return JSON.parse(stdout)[0].results;
}

/** Polls fn every 1.5 s until it returns true or timeoutMs passes. */
export async function until(fn, timeoutMs = 20000) {
  const end = Date.now() + timeoutMs;
  while (true) {
    if (await fn()) return true;
    if (Date.now() >= end) return false;
    await new Promise((r) => setTimeout(r, 1500));
  }
}
