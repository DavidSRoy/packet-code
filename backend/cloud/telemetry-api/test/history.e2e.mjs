// End-to-end checks for the D1 history store, against a running `wrangler dev` (default http://127.0.0.1:8787).
// Uses the tokens from .dev.vars. Run through `npm test` or `bash local-test.sh`.
import { d1, until } from "./d1.mjs";

const BASE = process.env.API ?? "http://127.0.0.1:8787";
const ING = { Authorization: "Bearer dev-ingest-token", "Content-Type": "application/json" };
const RD = { Authorization: "Bearer dev-read-token" };
const T0 = Date.now() - 5000;
let fails = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); if (!ok) fails++; };
const get = (p, h = RD) => fetch(BASE + p, { headers: h });
const post = (p, body, h = ING) => fetch(BASE + p, { method: "POST", headers: h, body: JSON.stringify(body) });
const patch = (p, body, h = RD) => fetch(BASE + p, { method: "PATCH", headers: { ...h, "Content-Type": "application/json" }, body: JSON.stringify(body) });
const del = (p, h = RD) => fetch(BASE + p, { method: "DELETE", headers: h });
const tel = (id) => "/v1/drones/" + id + "/telemetry";
void [until, get, post, patch, del, tel, T0, BASE, ING, RD]; // shared with the history checks added by later tasks

const tables = (await d1("SELECT name FROM sqlite_master WHERE type = 'table'")).map((r) => r.name);
for (const t of ["drones", "samples", "flights", "messages", "command_events", "orders", "order_events"])
  check(`history table ${t}`, tables.includes(t));

if (fails) { console.log(`${fails} FAILED`); process.exit(1); }
console.log("ALL PASS");
