# Telemetry History Store Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep every telemetry sample, flight, message, command step and order step permanently in a D1 database, filled from the Durable Objects without touching the telemetry POST.

**Architecture:** The Durable Objects stay the place where writes happen. Each object keeps local rows and a timer (its alarm) copies them to D1 in batches, moving a cursor or a flag only after D1 confirms. The same timer forwards command status changes to the Orders object, which becomes the only writer of an order's trip steps.

**Tech Stack:** Cloudflare Workers, SQLite Durable Objects, D1, TypeScript, wrangler 4.152, Node 24 (`node --test` with type stripping), Python 3 for the laptop change.

**Spec:** `docs/superpowers/specs/2026-11-30-telemetry-store-dashboard-design.md`. This plan covers sections 1 to 5 and the store parts of 7. The dashboard (section 6) gets its own plan and branch once Task 1's migration exists.

Paths below are relative to the repo root. `API` means `backend/cloud/telemetry-api`.

## Global Constraints

- The telemetry POST never calls D1 and never calls another Durable Object.
- Every copy statement can run twice with the same result. A cursor or flag moves only after D1 confirms.
- A local row is deleted only when it is both older than 24 h and already copied.
- All times are integer milliseconds since the epoch, UTC.
- Existing response shapes do not change. `/track` keeps its 24 h window. `/state` gains one additive block, `telemetry_radio`.
- New code: strict TypeScript, no `any`, no `as` casts (`as const` is not a cast and is allowed). New logic goes in new modules; `API/src/index.ts` gets call sites only and must not end the plan longer than it starts (1,211 lines; checked in Task 8).
- Pure modules under `API/src/history/` and `API/src/orders-rules.ts` import nothing from `index.ts` except with `import type`, and never import `cloudflare:workers`. Relative imports use the `.ts` extension.
- No new dependencies in `API`.
- Error logs use `[Module:Function] Description — {context}`.
- No flight locations in code, tests, commits or PR text. Tests use only coordinates already in `test/e2e.mjs` and `mock-drone.mjs`.
- Local servers: `wrangler dev` on port 8787. Never use ports 3000 or 8650.
- Conventional commits, one logical change each, no attribution lines, never force-push. Work only in this worktree.
- Remote Cloudflare resources are Tanner's. Use `--local` only. Never run `wrangler deploy`, `wrangler d1 create` or a remote migration.

## Sample columns (shared by Tasks 1, 3 and 5)

The 50 columns of a sample, in order, with the `Telemetry` field each comes from. Booleans are stored as 0 or 1; a `null` boolean stays `null`. When `link` is 0, every column after `link` is `null`.

| Column | Type | From |
|---|---|---|
| `ts` | INTEGER | the Worker's receive time |
| `laptop_ts` | INTEGER | `ts` |
| `flight_id` | TEXT | the flight the sample belongs to |
| `link` | INTEGER | `link !== false` |
| `lat`, `lon` | REAL | `lat`, `lon`; both `null` when they are 0 and 0 |
| `lat_fc`, `lon_fc`, `alt_msl_m`, `height_m` | REAL | `lat_fc`, `lon_fc`, `alt_msl`, `height` |
| `vn_ms`, `ve_ms`, `vd_ms`, `hdg_deg`, `yaw_deg`, `roll_deg`, `pitch_deg` | REAL | `vn`, `ve`, `vd`, `hdg`, `yaw`, `roll`, `pitch` |
| `mode` | TEXT | `mode` |
| `armed` | INTEGER | `armed` |
| `batt_v`, `batt_a`, `batt_pct`, `batt_mah` | REAL | same names |
| `gps_fix`, `sats` | INTEGER | same names |
| `gps_quality` | TEXT | `gps_q` |
| `gps_hacc_m`, `gps_hdop` | REAL | `gps_hacc`, `gps_hdop` |
| `pos_filtered` | INTEGER | `pos_filtered` |
| `rc_ok`, `rc_rssi`, `kill_switch_on`, `backend_switch_on` | INTEGER | `rc_ok`, `rssi`, `sd_stop`, `sa_on` |
| `trip_state`, `trip_command_id` | TEXT | `autonomy.mission.state`, `.cmd_id` |
| `trip_item`, `trip_items` | INTEGER | `autonomy.mission.item`, `.items` |
| `flyto_state`, `flyto_command_id` | TEXT | `flyto.state`, `flyto.cmd_id`, when they are strings |
| `radio_gnd_db`, `radio_gnd_noise_dbm`, `radio_air_db`, `radio_air_noise_dbm` | REAL | `radio.gnd_db`, `.gnd_noise`, `.air_db`, `.air_noise` |
| `radio_rxerrors` | INTEGER | `radio.rxerrors` |
| `box_id`, `box_tags` | INTEGER | `box_camera.box.id`, `.ntags` |
| `box_x_m`, `box_y_m`, `box_z_m`, `box_yaw_deg` | REAL | `box_camera.box.drone_m[0..2]`, `.yaw_deg` |

## Review Focus

1. A flight that arms and disarms inside one copy interval is still one flight row with a summary. Test in Task 5.
2. After an outage, more rows wait than one batch holds; all of them arrive, in order. Test in Task 2.
3. The laptop reconnects with a stale `armed: true` and no drone link; no flight opens. Test in Task 4.
4. An order is created, cancelled and deleted before the first copy; D1 still has it, with `deleted_at`. Test in Task 7.
5. A bench run with no GPS fix and no battery values gives a summary of nulls and a distance of 0, never `NaN`. Test in Task 4.

## File Structure

| File | Responsibility |
|---|---|
| `API/migrations/0001_history.sql` (new) | The D1 schema |
| `API/src/history/sink.ts` (new) | `HistoryStatement`, the D1 adapter, the copy-then-confirm step |
| `API/src/history/sample.ts` (new) | Sample columns, telemetry to row, radio validation |
| `API/src/history/flights.ts` (new) | Flight open and close rules, flight summary |
| `API/src/history/drone-history.ts` (new) | Drone object glue: local tables, record, copy, prune |
| `API/src/history/order-history.ts` (new) | Orders object glue: event log, copy |
| `API/src/orders-rules.ts` (new) | Order statuses, legal moves, command-to-order mapping (moved out of `index.ts`) |
| `API/src/index.ts` | Call sites only |
| `API/test/unit/*.test.ts` (new) | Unit tests for the pure modules |
| `API/test/d1.mjs`, `API/test/history.e2e.mjs` (new) | D1 reader for tests; history end-to-end checks |
| `backend/ground_control/server.py`, `test_radio_levels.py` | The `radio` block in the push |

---

### Task 1: History database, binding, and a way for tests to read it

**Files:**
- Create: `API/migrations/0001_history.sql`, `API/test/d1.mjs`, `API/test/history.e2e.mjs`
- Modify: `API/wrangler.jsonc`, `API/src/index.ts` (`Env` only), `API/local-test.sh`, `API/package.json`, `API/README.md`

**Interfaces:**
- Produces: `Env.HISTORY: D1Database`. In `test/d1.mjs`: `d1(sql: string): Promise<object[]>` (rows of one local query) and `until(fn: () => Promise<boolean>, timeoutMs = 20000): Promise<boolean>` (polls every 1.5 s).
- Produces, at the top of `test/history.e2e.mjs`, for every later task: `BASE`, `ING`, `RD`, `T0`, `check`, `get(path, headers = RD)`, `post(path, body, headers = ING)`, `patch(path, body, headers = RD)`, `del(path, headers = RD)`, all as in `e2e.mjs`, plus `tel = (id) => "/v1/drones/" + id + "/telemetry"`.

- [ ] **Step 1: Write the failing test** in `API/test/history.e2e.mjs`. It follows `e2e.mjs`: a `check(name, ok)` helper, `fails` counter, exit code 1 on any failure.

```js
import { d1, until } from "./d1.mjs";
const tables = (await d1("SELECT name FROM sqlite_master WHERE type = 'table'")).map((r) => r.name);
for (const t of ["drones", "samples", "flights", "messages", "command_events", "orders", "order_events"])
  check(`history table ${t}`, tables.includes(t));
```

- [ ] **Step 2: Run it.** `cd backend/cloud/telemetry-api && node test/history.e2e.mjs`. Expected: fails, `test/d1.mjs` does not exist.

- [ ] **Step 3: Write the migration.** In `samples`, one column per line: `drone_id TEXT NOT NULL`, then the 50 shared sample columns in order, with `ts INTEGER NOT NULL` and `link INTEGER NOT NULL`.

```sql
CREATE TABLE drones (id TEXT PRIMARY KEY, first_seen_at INTEGER NOT NULL);
-- samples: PRIMARY KEY (drone_id, ts), WITHOUT ROWID
CREATE INDEX samples_flight ON samples (flight_id, ts) WHERE flight_id IS NOT NULL;
CREATE TABLE flights (
  id TEXT PRIMARY KEY, drone_id TEXT NOT NULL, started_at INTEGER NOT NULL, ended_at INTEGER, end_observed INTEGER,
  duration_s REAL, sample_count INTEGER, max_height_m REAL, max_ground_speed_ms REAL, distance_m REAL,
  batt_pct_start REAL, batt_pct_end REAL, mah_used REAL, min_batt_v REAL, gps_worst_quality TEXT,
  command_id TEXT, start_lat REAL, start_lon REAL, end_lat REAL, end_lon REAL);
CREATE INDEX flights_drone_started ON flights (drone_id, started_at);
CREATE TABLE messages (drone_id TEXT NOT NULL, ts INTEGER NOT NULL, text TEXT NOT NULL, severity INTEGER NOT NULL,
  PRIMARY KEY (drone_id, ts, text)) WITHOUT ROWID;
CREATE TABLE command_events (drone_id TEXT NOT NULL, seq INTEGER NOT NULL, command_id TEXT NOT NULL, ts INTEGER NOT NULL,
  action TEXT NOT NULL, pad TEXT, args TEXT, status TEXT NOT NULL, reason TEXT, PRIMARY KEY (drone_id, seq)) WITHOUT ROWID;
CREATE TABLE orders (id TEXT PRIMARY KEY, status TEXT NOT NULL, items TEXT NOT NULL, pickup TEXT NOT NULL, dropoff TEXT NOT NULL,
  drone_id TEXT, command_id TEXT, reason TEXT, flight_plan TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
CREATE TABLE order_events (order_id TEXT NOT NULL, seq INTEGER NOT NULL, ts INTEGER NOT NULL, status TEXT NOT NULL,
  drone_id TEXT, command_id TEXT, reason TEXT, source TEXT NOT NULL CHECK (source IN ('api', 'dispatch', 'trip')),
  PRIMARY KEY (order_id, seq)) WITHOUT ROWID;
```

Other indexes wait for the dashboard plan, which knows its queries.

- [ ] **Step 4: Add the binding** to `wrangler.jsonc`: `d1_databases: [{ binding: "HISTORY", database_name: "packet-history", database_id: "00000000-0000-0000-0000-000000000000", migrations_dir: "migrations" }]`, with a comment that the id is local only and Tanner supplies the real one before deploy (Task 10). Add `HISTORY: D1Database` to `Env`.

- [ ] **Step 5: Write `test/d1.mjs`.** `d1` runs `npx wrangler d1 execute packet-history --local --json --command <sql>` with `execFile` from `API` and returns the first result set's rows. `until` is as in Interfaces.

- [ ] **Step 6: Wire the scripts.** `package.json`: `"test": "node test/e2e.mjs && node test/history.e2e.mjs"`, `"test:unit": "node --test test/unit/*.test.ts"`, `"db:local": "wrangler d1 migrations apply packet-history --local"`. `local-test.sh`: run `CI=1 npm run db:local` before `wrangler dev`, and `npm run test:unit` before `npm test`. `README.md`: add the `db:local` line to "Run and deploy".

- [ ] **Step 7: Run it.** `bash local-test.sh`. Expected: every existing check passes and the seven `history table` checks pass. This also proves that a second process can read the local D1 while `wrangler dev` runs. If it cannot, stop and report BLOCKED; do not add a read endpoint.

- [ ] **Step 8: Commit.** `feat(telemetry): add the history database and its local test reader`

---

### Task 2: Copy-then-confirm step

**Files:**
- Create: `API/src/history/sink.ts`, `API/test/unit/sink.test.ts`
- Modify: `API/tsconfig.json` (`"allowImportingTsExtensions": true`, `"verbatimModuleSyntax": true`)

**Interfaces:**
- Produces:

```ts
export const RETRY_MS = 10_000, KEEP_MS = 24 * 3600_000;
export interface FlushResult { pending: boolean; failed: boolean }
export interface HistoryStatement { sql: string; params: (string | number | null)[] }
export interface HistorySink { write(statements: HistoryStatement[]): Promise<void> }
export function d1Sink(db: D1Database): HistorySink;   // one db.batch() per write
/** Copies one batch. Returns the number of rows copied; 0 means nothing was pending. */
export function copyPending<T>(read: () => T[], toStatements: (rows: T[]) => HistoryStatement[],
  sink: HistorySink, done: (rows: T[]) => void): Promise<number>;
```

- [ ] **Step 1: Write the failing tests.**

```ts
const stmt = (n: number): HistoryStatement => ({ sql: "INSERT", params: [n] });
function source(rows: number[]) {
  let left = [...rows];
  return { read: (limit: number) => left.slice(0, limit), done: (b: number[]) => { left = left.slice(b.length); }, left: () => left };
}
test("copies in batches until nothing is left", async () => {
  const src = source(Array.from({ length: 450 }, (_, i) => i));
  const writes: number[] = [];
  const sink = { write: async (s: HistoryStatement[]) => { writes.push(s.length); } };
  let total = 0, n = 0;
  while ((n = await copyPending(() => src.read(200), (r) => r.map(stmt), sink, src.done)) > 0) total += n;
  assert.deepEqual(writes, [200, 200, 50]);
  assert.equal(total, 450);
  assert.equal(src.left().length, 0);
});
test("a failed write keeps the rows and rethrows", async () => {
  const src = source([1, 2, 3]);
  const sink = { write: async () => { throw new Error("D1 down"); } };
  await assert.rejects(copyPending(() => src.read(200), (r) => r.map(stmt), sink, src.done), /D1 down/);
  assert.equal(src.left().length, 3);
});
test("nothing pending writes nothing", async () => {
  let wrote = false;
  assert.equal(await copyPending(() => [], () => [], { write: async () => { wrote = true; } }, () => {}), 0);
  assert.equal(wrote, false);
});
```

- [ ] **Step 2: Run.** `npm run test:unit`. Expected: fails, module not found.
- [ ] **Step 3: Implement `sink.ts`.** `done` is called only after `sink.write` resolves.
- [ ] **Step 4: Run.** `npm run test:unit` and `npm run check`. Expected: 3 pass; type check clean.
- [ ] **Step 5: Commit.** `feat(telemetry): add the copy-then-confirm step for history`

---

### Task 3: Sample rows

**Files:**
- Create: `API/src/history/sample.ts`, `API/test/unit/sample.test.ts`

**Interfaces:**
- Consumes: `HistoryStatement` (Task 2); `import type { Telemetry } from "../index.ts"`.
- Produces:

```ts
export interface Radio { gnd_db: number | null; gnd_noise: number | null; air_db: number | null;
  air_noise: number | null; rxerrors: number | null; age_s: number | null }
export function cleanRadio(v: unknown): Radio | null;          // not an object: null; each field: a finite number or null
export const SAMPLE_COLUMNS;                                   // the shared sample columns, `as const`: { name, type }[]
export type SampleColumn = typeof SAMPLE_COLUMNS[number]["name"];
export type SampleRow = Record<SampleColumn, string | number | null>;
export function toSampleRow(t: Telemetry, receivedAt: number, flightId: string | null): SampleRow;
export function sampleStatement(droneId: string, row: SampleRow): HistoryStatement;   // INSERT OR IGNORE INTO samples
```

`Telemetry` gains `radio?: Radio | null` (Task 5 adds it to `index.ts`). The columns and their sources are the shared sample columns table above.

- [ ] **Step 1: Write the failing tests.** Build one full telemetry object `T` with `ts: 1000`, `link: true`, `lat: 1.5`, `lon: 2.5`, `vn: 3`, `armed: true`, `gps_q: "good"`, `rssi: 200`, `sd_stop: false`, `sa_on: true`, `autonomy.mission = { state: "enroute", cmd_id: "cmd_1", item: 2, items: 5, … }`, `flyto: { state: "idle", cmd_id: null }`, `radio: { gnd_db: 27.4, gnd_noise: -89, air_db: 34.7, air_noise: -95, rxerrors: 271, age_s: 0.4 }`, and a `box_camera.box` with `id: 1`, `ntags: 2`, `drone_m: [0.21, -0.01, 0.27]`, `yaw_deg: 179.8`.

```ts
test("maps a linked sample", () => {
  const r = toSampleRow(T, 5000, "flt_x");
  assert.deepEqual(Object.keys(r), SAMPLE_COLUMNS.map((c) => c.name));
  assert.equal(SAMPLE_COLUMNS.length, 50);
  assert.deepEqual([r.ts, r.laptop_ts, r.flight_id, r.link, r.lat, r.vn_ms, r.armed], [5000, 1000, "flt_x", 1, 1.5, 3, 1]);
  assert.deepEqual([r.gps_quality, r.rc_rssi, r.kill_switch_on, r.backend_switch_on], ["good", 200, 0, 1]);
  assert.deepEqual([r.trip_state, r.trip_command_id, r.trip_item, r.trip_items, r.flyto_state, r.flyto_command_id],
    ["enroute", "cmd_1", 2, 5, "idle", null]);
  assert.deepEqual([r.radio_gnd_db, r.radio_gnd_noise_dbm, r.radio_rxerrors], [27.4, -89, 271]);
  assert.deepEqual([r.box_id, r.box_tags, r.box_x_m, r.box_y_m, r.box_z_m, r.box_yaw_deg], [1, 2, 0.21, -0.01, 0.27, 179.8]);
});
test("a sample without a drone link keeps only its time, flight and link", () => {
  const r = toSampleRow({ ...T, link: false }, 5000, "flt_x");
  const rest = Object.entries(r).filter(([k]) => !["ts", "laptop_ts", "flight_id", "link"].includes(k));
  assert.equal(r.link, 0);
  assert.ok(rest.every(([, v]) => v === null));
});
test("position 0, 0 is no fix", () => {
  const r = toSampleRow({ ...T, lat: 0, lon: 0 }, 5000, null);
  assert.deepEqual([r.lat, r.lon], [null, null]);
});
test("the D1 statement is idempotent and complete", () => {
  const s = sampleStatement("d1", toSampleRow(T, 5000, null));
  assert.match(s.sql, /^INSERT OR IGNORE INTO samples \(drone_id, ts,/);
  assert.equal(s.params.length, 51);
  assert.equal(s.params[0], "d1");
});
test("the migration has the same sample columns", () => {
  const sqlText = readFileSync(new URL("../../migrations/0001_history.sql", import.meta.url), "utf8");
  const body = sqlText.split("CREATE TABLE samples (")[1].split("PRIMARY KEY")[0];
  const names = body.split("\n").map((l) => l.trim().split(/\s+/)[0]).filter((n) => /^[a-z_]+$/.test(n));
  assert.deepEqual(names, ["drone_id", ...SAMPLE_COLUMNS.map((c) => c.name)]);
});
test("cleanRadio", () => {
  assert.equal(cleanRadio("x"), null);
  assert.equal(cleanRadio(null), null);
  assert.deepEqual(cleanRadio({ gnd_db: 27.4, gnd_noise: -89, air_db: "9", air_noise: Infinity, rxerrors: 271, age_s: 0.4 }),
    { gnd_db: 27.4, gnd_noise: -89, air_db: null, air_noise: null, rxerrors: 271, age_s: 0.4 });
});
```

- [ ] **Step 2: Run.** `npm run test:unit`. Expected: fails, module not found.
- [ ] **Step 3: Implement `sample.ts`** from the table and the signatures.
- [ ] **Step 4: Run.** `npm run test:unit` and `npm run check`. Expected: all pass.
- [ ] **Step 5: Commit.** `feat(telemetry): map telemetry to history sample rows`

---

### Task 4: Flight rules and summary

**Files:**
- Create: `API/src/history/flights.ts`, `API/test/unit/flights.test.ts`

**Interfaces:**
- Consumes: `SampleRow` (Task 3), `HistoryStatement` (Task 2).
- Produces:

```ts
export const STALE_FLIGHT_MS = 600_000;
export interface OpenFlight { id: string; lastLinkAt: number }       // lastLinkAt: time of the newest sample with a drone link
export interface FlightStep {
  stale: { id: string; endedAt: number } | null;   // the open flight timed out before this sample
  opened: string | null;                            // this sample opens a flight
  closed: string | null;                            // this sample closes a flight; the sample belongs to it
  flightId: string | null;                          // the flight this sample belongs to
  store: boolean;                                   // false: drop the sample
}
export function stepFlight(open: OpenFlight | null, s: { ts: number; link: boolean; armed: boolean }, newId: () => string): FlightStep;
export function staleFlight(open: OpenFlight | null, now: number): { id: string; endedAt: number } | null;
export interface FlightRow { id: string; started_at: number; ended_at: number | null; end_observed: number | null;
  duration_s: number | null; sample_count: number | null; max_height_m: number | null; max_ground_speed_ms: number | null;
  distance_m: number | null; batt_pct_start: number | null; batt_pct_end: number | null; mah_used: number | null;
  min_batt_v: number | null; gps_worst_quality: string | null; command_id: string | null;
  start_lat: number | null; start_lon: number | null; end_lat: number | null; end_lon: number | null }
/** rows: the flight's samples with link = 1, oldest first. */
export function summarizeFlight(id: string, rows: SampleRow[], endedAt: number, observed: boolean): FlightRow;
export function flightStatement(droneId: string, f: FlightRow): HistoryStatement;   // INSERT OR REPLACE INTO flights
```

Summary rules: `started_at` is the first row's `ts`. `distance_m` is the sum of great-circle distances between consecutive rows that both have `lat` and `lon`. `max_ground_speed_ms` is the largest `hypot(vn_ms, ve_ms)`. `mah_used` is the last minus the first non-null `batt_mah`. `gps_worst_quality` ranks `good` < `poor` < `bad`. `command_id` is the first non-null `trip_command_id` or `flyto_command_id`. A value with no data is `null`; `distance_m` is 0.

- [ ] **Step 1: Write the failing tests.**

```ts
const id = () => "flt_new";
const none = { stale: null, opened: null, closed: null };
const open = { id: "flt_a", lastLinkAt: 1000 };
test("no flight open", () => {
  assert.deepEqual(stepFlight(null, { ts: 10, link: true, armed: false }, id), { ...none, flightId: null, store: true });
  assert.deepEqual(stepFlight(null, { ts: 10, link: true, armed: true }, id), { ...none, opened: "flt_new", flightId: "flt_new", store: true });
  assert.deepEqual(stepFlight(null, { ts: 10, link: false, armed: true }, id), { ...none, flightId: null, store: false });
});
test("flight open", () => {
  assert.deepEqual(stepFlight(open, { ts: 2000, link: true, armed: true }, id), { ...none, flightId: "flt_a", store: true });
  assert.deepEqual(stepFlight(open, { ts: 2000, link: true, armed: false }, id), { ...none, closed: "flt_a", flightId: "flt_a", store: true });
  assert.deepEqual(stepFlight(open, { ts: 2000, link: false, armed: false }, id), { ...none, flightId: "flt_a", store: true });
});
test("ten minutes with no drone link ends the flight unobserved", () => {
  const stale = { id: "flt_a", endedAt: 1000 };
  assert.equal(staleFlight(open, 1000 + 599_999), null);
  assert.deepEqual(staleFlight(open, 1000 + 600_000), stale);
  assert.deepEqual(stepFlight(open, { ts: 601_000, link: true, armed: true }, id),
    { stale, opened: "flt_new", closed: null, flightId: "flt_new", store: true });
  assert.deepEqual(stepFlight(open, { ts: 601_000, link: false, armed: true }, id),
    { stale, opened: null, closed: null, flightId: null, store: false });
});
```

For the summary, `row(ts, over)` returns a `SampleRow` of nulls with `ts`, `link: 1` and the overrides.

```ts
test("summary of a flight", () => {
  const f = summarizeFlight("flt_a", [
    row(1000, { lat: 47, lon: -122, height_m: 0, vn_ms: 0, ve_ms: 0, batt_pct: 80, batt_mah: 100, batt_v: 24.0, gps_quality: "good" }),
    row(2000, { lat: 47.00001, lon: -122, height_m: 5, vn_ms: 3, ve_ms: 4, batt_pct: 79, batt_mah: 110, batt_v: 23.1, gps_quality: "poor", trip_command_id: "cmd_9" }),
    row(3000, { lat: 47.00002, lon: -122, height_m: 2, vn_ms: 0, ve_ms: 0, batt_pct: 78, batt_mah: 125, batt_v: 23.5, gps_quality: "good" }),
  ], 3000, true);
  assert.deepEqual([f.id, f.started_at, f.ended_at, f.end_observed, f.duration_s, f.sample_count], ["flt_a", 1000, 3000, 1, 2, 3]);
  assert.deepEqual([f.max_height_m, f.max_ground_speed_ms, f.batt_pct_start, f.batt_pct_end, f.mah_used, f.min_batt_v], [5, 5, 80, 78, 25, 23.1]);
  assert.deepEqual([f.gps_worst_quality, f.command_id, f.start_lat, f.end_lat], ["poor", "cmd_9", 47, 47.00002]);
  assert.ok(Math.abs((f.distance_m ?? 0) - 2.22) < 0.05);
});
test("summary of a bench run with no GPS and no battery values", () => {
  const f = summarizeFlight("flt_b", [row(1000, {}), row(2000, {})], 2000, false);
  assert.deepEqual([f.end_observed, f.sample_count, f.distance_m], [0, 2, 0]);
  assert.deepEqual([f.max_height_m, f.max_ground_speed_ms, f.batt_pct_start, f.batt_pct_end, f.mah_used, f.min_batt_v,
    f.gps_worst_quality, f.command_id, f.start_lat, f.end_lon], [null, null, null, null, null, null, null, null, null, null]);
});
test("the flight statement replaces by id", () => {
  const s = flightStatement("d1", summarizeFlight("flt_b", [row(1000, {})], 1000, true));
  assert.match(s.sql, /^INSERT OR REPLACE INTO flights \(id, drone_id,/);
  assert.equal(s.params.length, 20);
});
```

- [ ] **Step 2: Run.** `npm run test:unit`. Expected: fails, module not found.
- [ ] **Step 3: Implement `flights.ts`.**
- [ ] **Step 4: Run.** `npm run test:unit` and `npm run check`. Expected: all pass.
- [ ] **Step 5: Commit.** `feat(telemetry): add flight rules and the flight summary`

---

### Task 5: Drone object buffers samples and flights and copies them to D1

**Files:**
- Create: `API/src/history/drone-history.ts`
- Modify: `API/src/index.ts` (`Telemetry`, `cleanTelemetry`, `toState`, `DroneState` constructor, `ingest`, `track`, new `alarm`), `API/test/history.e2e.mjs`, `API/README.md`

**Interfaces:**
- Consumes: Tasks 2, 3, 4.
- Produces, in `drone-history.ts`:

```ts
export const FLUSH_MS = 5_000, SAMPLE_BATCH = 200;             // RETRY_MS, KEEP_MS, FlushResult come from sink.ts
export function ensureDroneHistory(sql: SqlStorage): void;      // local tables: meta, samples, flights
export function rememberDroneId(sql: SqlStorage, id: string): void;
export function droneIdOf(sql: SqlStorage): string | null;
export function recordSample(sql: SqlStorage, t: Telemetry, now: number): void;
export function closeStaleFlight(sql: SqlStorage, now: number): void;
export function hasOpenFlight(sql: SqlStorage): boolean;
export function flushDroneHistory(sql: SqlStorage, droneId: string, sink: HistorySink): Promise<FlushResult>;
export function pruneDroneHistory(sql: SqlStorage, now: number): void;
```

Decisions the code must follow:

- **Local tables.** `meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)` holds `drone_id` and `samples_cursor`. `samples` has `ts INTEGER PRIMARY KEY` and the Task 3 columns, built from `SAMPLE_COLUMNS`. `flights` has the `FlightRow` columns and `copied INTEGER NOT NULL DEFAULT 0`. The `track` table is no longer created or written.
- **No state in memory.** The open flight is read from storage on each call: the `flights` row with `ended_at IS NULL`, and `lastLinkAt` from the newest `samples` row with `link = 1`. A restarted object behaves the same.
- **`recordSample`** runs `stepFlight`, closes a stale flight, opens or closes as told, and writes the row when `store` is true. A close writes the `summarizeFlight` result from the flight's local rows with `link = 1`.
- **Flight copy race.** A flight changes once after it is first copied. `copied` is 0 (nothing), 1 (open row copied) or 2 (closed row copied). A flight is pending while `copied` is below its state. After a copy, set `copied` to the state that was read, not the state now.
- **`flushDroneHistory`** copies samples after the cursor (`SAMPLE_BATCH` at a time, with one `INSERT OR IGNORE INTO drones (id, first_seen_at)` per batch), then pending flights. It catches a failed stage, logs `[History:flushDroneHistory] copy failed — {drone, stage}`, and reports `failed`. `pending` is true when a stage copied a full batch.
- **`pruneDroneHistory`** deletes samples older than `KEEP_MS` at or before the cursor, and flights closed longer than `KEEP_MS` with `copied = 2`.
- **`ingest`** calls `rememberDroneId`, `recordSample`, then sets the alarm to `now + FLUSH_MS` only when no earlier alarm is set. It does not await D1.
- **`alarm`** runs `closeStaleFlight`, `flushDroneHistory`, and every 60th run `pruneDroneHistory`. Next alarm: `RETRY_MS` after a failure; at once when `pending`; `FLUSH_MS` while a flight is open; none otherwise. The whole handler is in a `try`; the `catch` logs and sets the alarm to `RETRY_MS`.
- **`/track`** reads `samples` where `link = 1` and `lat` is not null. Its response is unchanged.
- **Radio.** `Telemetry.radio`, `cleanTelemetry` (`out.radio = cleanRadio(b.radio)`), and `telemetry_radio: t.radio ?? null` in `toState`.

- [ ] **Step 1: Write the failing end-to-end checks** in `history.e2e.mjs`. `sample(i, over)` is the `e2e.mjs` sample with a `radio` block `{ gnd_db: 27.4, gnd_noise: -89, air_db: 34.7, air_noise: -95, rxerrors: 271, age_s: 0.4 }`, `batt_pct: 80 - i`, `batt_mah: [100, 110, 125, 130][i]`. `H` is `hist-<time>`.

```js
// 2 samples with a link but no GPS fix, 3 armed, 1 disarmed
for (const s of [{ armed: false, lat: null, lon: null }, { armed: false, lat: null, lon: null }]) await post(tel(H), sample(0, s));
for (let i = 0; i < 3; i++) await post(tel(H), sample(i));
await post(tel(H), sample(3, { armed: false, height: 0, lat: 37.7749 + 2e-5 }));
const q = (sql) => d1(sql.replaceAll("$H", `'${H}'`));
check("6 samples reach D1", await until(async () => (await q("SELECT count(*) AS n FROM samples WHERE drone_id = $H"))[0].n === 6));
check("samples without a fix are kept", (await q("SELECT count(*) AS n FROM samples WHERE drone_id = $H AND lat IS NULL"))[0].n === 2);
const s0 = (await q("SELECT * FROM samples WHERE drone_id = $H AND armed = 1 ORDER BY ts LIMIT 1"))[0];
check("sample fields", s0.batt_pct === 80 && s0.gps_quality === "bad" && s0.rc_rssi === 200 && s0.backend_switch_on === 1
  && s0.box_x_m === 0.21 && s0.radio_gnd_db === 27.4 && s0.radio_air_noise_dbm === -95 && s0.link === 1);
const fl = await q("SELECT * FROM flights WHERE drone_id = $H");
check("one closed flight", fl.length === 1 && fl[0].ended_at !== null && fl[0].end_observed === 1 && fl[0].sample_count === 4);
check("flight summary", fl[0].max_height_m === 3 && fl[0].batt_pct_start === 80 && fl[0].batt_pct_end === 77
  && fl[0].mah_used === 30 && fl[0].distance_m > 2.0 && fl[0].distance_m < 2.5 && fl[0].command_id === null);
check("4 samples carry the flight", (await q(`SELECT count(*) AS n FROM samples WHERE flight_id = '${fl[0].id}'`))[0].n === 4);
check("drone is registered", (await q("SELECT count(*) AS n FROM drones WHERE id = $H"))[0].n === 1);
let j = await (await get(`/v1/drones/${H}/track?since=0`)).json();
check("/track is unchanged: only samples with a fix", j.count === 4 && j.points[0].height_m === 1);
j = await (await get(`/v1/drones/${H}/state`)).json();
check("/state has telemetry_radio", j.telemetry_radio.gnd_db === 27.4 && j.telemetry_radio.rxerrors === 271);

// Review Focus 1: arm and disarm inside one copy interval
const S = `short-${Date.now() % 1e6}`;
await post(tel(S), sample(0));
await post(tel(S), sample(1, { armed: false }));
check("a short flight is one closed flight", await until(async () => {
  const f = await d1(`SELECT * FROM flights WHERE drone_id = '${S}'`);
  return f.length === 1 && f[0].ended_at !== null && f[0].sample_count === 2;
}));

// D1 outage: the POST still succeeds, and the rows arrive later
const O = `outage-${Date.now() % 1e6}`;
await d1("ALTER TABLE samples RENAME TO samples_off");
const r1 = await post(tel(O), sample(0, { armed: false })), r2 = await post(tel(O), sample(1, { armed: false }));
check("POST succeeds while D1 fails", r1.ok && r2.ok);
check("live state still updates", (await (await get(`/v1/drones/${O}/position`)).json()).online === true);
await new Promise((res) => setTimeout(res, 7000));
await d1("ALTER TABLE samples_off RENAME TO samples");
check("rows arrive after D1 recovers", await until(async () =>
  (await d1(`SELECT count(*) AS n FROM samples WHERE drone_id = '${O}'`))[0].n === 2, 40000));
```

- [ ] **Step 2: Run.** `bash local-test.sh`. Expected: the new checks fail (no rows in D1); every `e2e.mjs` check passes.
- [ ] **Step 3: Implement `drone-history.ts`** and the `index.ts` call sites.
- [ ] **Step 4: Run.** `bash local-test.sh`. Expected: all pass.
- [ ] **Step 5: Document.** `README.md`: the `telemetry_radio` block in the `/state` table.
- [ ] **Step 6: Commit.** `feat(telemetry): keep samples and flights in the history database`

---

### Task 6: Messages and command steps in D1

**Files:**
- Modify: `API/src/history/drone-history.ts`, `API/src/index.ts` (`ingest`, `setStatus`, `exchange`, `command`), `API/test/history.e2e.mjs`

**Interfaces:**
- Produces:

```ts
export interface CommandEvent { seq: number; command_id: string; ts: number; action: string; pad: string | null;
  args: string | null; status: string; reason: string | null }
export function recordCommandEvent(sql: SqlStorage, commandId: string, now: number): void;   // snapshot of the commands row
// flushDroneHistory gains a last parameter, used in Task 8:
export function flushDroneHistory(sql: SqlStorage, droneId: string, sink: HistorySink,
  forward: (e: CommandEvent) => Promise<void>): Promise<FlushResult>;
```

Decisions:

- **Messages.** `messages` gains `synced INTEGER NOT NULL DEFAULT 0` (`ALTER TABLE`, in the `try`/`catch` pattern used for `commands.args`). The insert in `ingest` must name its columns, since the table now has four. The 24 h delete adds `AND synced = 1`. Copy: `INSERT OR IGNORE INTO messages (drone_id, ts, text, severity)`.
- **Command events.** Local `command_events (seq INTEGER PRIMARY KEY AUTOINCREMENT, command_id, ts, action, pad, args, status, reason, synced INTEGER NOT NULL DEFAULT 0, forwarded INTEGER NOT NULL DEFAULT 0)`. `recordCommandEvent` is one `INSERT … SELECT` from the `commands` row.
- **One place changes a command's status.** `setStatus` updates the row and calls `recordCommandEvent`. The two bulk updates (`superseded` in `command`, `expired` in `exchange`) select the ids first and call `setStatus` for each. `command` records the new `queued` row.
- **At once.** After any command status change, the alarm is set to now.
- **Prune:** command events older than `KEEP_MS` with `synced = 1 AND forwarded = 1`.
- In this task `forward` is passed as a function that does nothing, and events are inserted with `forwarded = 1`. Task 8 changes both.

- [ ] **Step 1: Write the failing checks.** `CMD` is `{ Authorization: "Bearer dev-command-token", "Content-Type": "application/json" }`.

```js
const M = `msg-${Date.now() % 1e6}`, t0 = Date.now();
await post(tel(M), sample(0, { armed: false, messages: [{ ts: t0, sev: 4, text: "one" }, { ts: t0 + 1, sev: 2, text: "two" }] }));
check("messages reach D1", await until(async () =>
  (await d1(`SELECT count(*) AS n FROM messages WHERE drone_id = '${M}' AND severity IN (2, 4)`))[0].n === 2));
let r = await fetch(`${BASE}/v1/drones/${M}/commands`, { method: "POST", headers: CMD, body: JSON.stringify({ action: "hold" }) });
const C = (await r.json()).command.id;
r = await post(tel(M), sample(1, { armed: false }));
check("the laptop picks the command up", (await r.json()).command?.id === C);
await post(tel(M), sample(2, { armed: false, acks: [{ id: C, status: "accepted", reason: null }] }));
check("command steps reach D1 in order", await until(async () => {
  const e = await d1(`SELECT status FROM command_events WHERE command_id = '${C}' ORDER BY seq`);
  return e.map((x) => x.status).join() === "queued,delivered,accepted";
}));
```

- [ ] **Step 2: Run.** `bash local-test.sh`. Expected: the three new checks fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** `bash local-test.sh`. Expected: all pass.
- [ ] **Step 5: Commit.** `feat(telemetry): keep messages and command steps in the history database`

---

### Task 7: Order rules module and the order trail

**Files:**
- Create: `API/src/orders-rules.ts`, `API/src/history/order-history.ts`, `API/test/unit/orders-rules.test.ts`
- Modify: `API/src/index.ts` (`Orders` class; `ORDER_STATUS`, `ORDER_NEXT`, `OrderStatus`, `mirrorTarget` move out), `API/test/history.e2e.mjs`

**Interfaces:**
- Produces, in `orders-rules.ts`:

```ts
export const ORDER_STATUS: readonly [...];             // moved unchanged
export type OrderStatus = typeof ORDER_STATUS[number];
export const ORDER_NEXT: Record<OrderStatus, OrderStatus[]>;   // moved unchanged
export function orderStatusForCommand(cmdStatus: string): OrderStatus | null;   // mirrorTarget, renamed
/** The order status a command status moves the order to, or null when there is no legal, different move. */
export function tripMove(current: OrderStatus, cmdStatus: string): OrderStatus | null;
```

- Produces, in `order-history.ts`:

```ts
export function ensureOrderHistory(sql: SqlStorage): void;
export function logOrderEvent(sql: SqlStorage, row: OrderRow, plan: FlightPlan | null,
  source: "api" | "dispatch" | "trip", ts: number, deleted: boolean): void;
export function flushOrderHistory(sql: SqlStorage, sink: HistorySink): Promise<FlushResult>;
```

Decisions:

- **Each event carries the whole order.** Local `order_events (seq INTEGER PRIMARY KEY AUTOINCREMENT, order_id, ts, source, deleted, status, items, pickup, dropoff, drone_id, command_id, reason, flight_plan, created_at, synced INTEGER NOT NULL DEFAULT 0)`. The copy needs no read of `orders`, so a deleted order still copies.
- **Every change logs once**, in the same synchronous step: `create` and `patch` (source `api`; not the no-op path), `putFlightPlan`, `linkCommand` and `setReason` (source `dispatch`), `setStatus` (source `trip`; Task 8 deletes it), `remove` (source `api`, `deleted` true, logged before the row is deleted).
- `FlushResult`, `RETRY_MS` and `KEEP_MS` come from `sink.ts` (Task 2).
- **Copy, per event, in `seq` order:** `INSERT OR REPLACE INTO orders (…)` from the event, with `updated_at = ts` and `deleted_at = ts` when `deleted`; then `INSERT OR IGNORE INTO order_events (order_id, seq, ts, status, drone_id, command_id, reason, source)`.
- **Timer.** After each event the Orders object sets its alarm to now when none is set. Its `alarm` runs `flushOrderHistory` and re-arms like the drone's: `RETRY_MS` after a failure, at once when `pending`.
- **Prune** on every 60th alarm: events older than `KEEP_MS` with `synced = 1`.
- `OrderRow` is exported from `index.ts` for the type import.

- [ ] **Step 1: Write the failing unit tests.**

```ts
test("tripMove", () => {
  assert.equal(tripMove("loaded", "in_progress"), "in_flight");
  assert.equal(tripMove("in_flight", "holding"), null);
  assert.equal(tripMove("in_flight", "done"), "delivered");
  assert.equal(tripMove("loaded", "done"), null);
  assert.equal(tripMove("loaded", "rejected"), "failed");
  assert.equal(tripMove("in_flight", "stopped_by_pilot"), "failed");
  assert.equal(tripMove("delivered", "failed"), null);
  assert.equal(tripMove("loaded", "queued"), null);
});
```

- [ ] **Step 2: Write the failing end-to-end checks.**

```js
const item = { name: "Bowl", qty: 2 };
r = await post("/v1/orders", { items: [item], pickup: "qfc", dropoff: "uplace" }, RD);
const A = (await r.json()).id;
await patch(`/v1/orders/${A}`, { status: "cancelled", reason: "changed mind" });
check("order and its steps reach D1", await until(async () => {
  const o = await d1(`SELECT status, reason, deleted_at FROM orders WHERE id = '${A}'`);
  const e = await d1(`SELECT status, source FROM order_events WHERE order_id = '${A}' ORDER BY seq`);
  return o[0]?.status === "cancelled" && o[0].reason === "changed mind" && o[0].deleted_at === null
    && e.map((x) => `${x.status}/${x.source}`).join() === "placed/api,cancelled/api";
}));
// Review Focus 4: created, cancelled and deleted before the first copy
r = await post("/v1/orders", { items: [item], pickup: "qfc", dropoff: "uplace" }, RD);
const B = (await r.json()).id;
await patch(`/v1/orders/${B}`, { status: "cancelled" });
await del(`/v1/orders/${B}`);
check("a deleted order stays in history", await until(async () => {
  const o = await d1(`SELECT status, deleted_at FROM orders WHERE id = '${B}'`);
  const n = (await d1(`SELECT count(*) AS n FROM order_events WHERE order_id = '${B}'`))[0].n;
  return o[0]?.status === "cancelled" && o[0].deleted_at !== null && n === 3;
}));
```

- [ ] **Step 3: Run.** `npm run test:unit`, then `bash local-test.sh`. Expected: the new tests fail.
- [ ] **Step 4: Implement.** `mirrorOrder` stays in this task and uses `orderStatusForCommand`.
- [ ] **Step 5: Run.** Both commands. Expected: all pass.
- [ ] **Step 6: Commit.** `feat(telemetry): keep a timestamped trail of every order`

---

### Task 8: The trip drives the order

**Files:**
- Modify: `API/src/index.ts` (`Orders.onCommandStatus`, drone `alarm`, the router; `mirrorOrder` and `Orders.setStatus` deleted), `API/src/history/drone-history.ts`, `API/test/e2e.mjs`, `API/test/history.e2e.mjs`, `API/README.md`

**Interfaces:**
- Consumes: `tripMove`, `orderStatusForCommand` (Task 7); `CommandEvent`, the `forward` parameter (Task 6).
- Produces: `Orders.onCommandStatus(commandId: string, cmdStatus: string, reason: string | null, ts: number): Promise<void>`.

Decisions:

- **`onCommandStatus`** finds the order by `command_id`. No order: return. It applies `tripMove`; `null`: return. Otherwise it writes the status with `updated_at = ts`, and for `failed` the reason `reason ?? existing ?? "trip failed"`, and logs an event with source `trip` and time `ts`.
- **Forward.** Command events are now inserted with `forwarded = 0` when `orderStatusForCommand(status)` is not null, else 1. `flushDroneHistory` runs the forward stage first: unforwarded events in `seq` order, `await forward(e)`, then `forwarded = 1`. This stage does not depend on D1: a D1 failure does not stop it, and its own failure does not stop the D1 stages.
- **`index.ts`** passes `forward` as a call to `env.ORDERS.getByName("orders").onCommandStatus(e.command_id, e.status, e.reason, e.ts)`.
- **`mirrorOrder` is deleted.** The three router call sites return the stored order.

- [ ] **Step 1: Write the failing check** in `history.e2e.mjs`. `dTel` and the routes upload are copied from the dispatch section of `e2e.mjs`, for drone `T = trip-<time>`.

```js
// order -> accepted -> picked_up -> loaded gives command id DC, as in e2e.mjs
await post(tel(T), dTel({ state: "enroute", cmd_id: DC }));
await new Promise((res) => setTimeout(res, 1200));
await post(tel(T), dTel({ state: "arrived", cmd_id: DC }));
// no GET of the order between the two POSTs
check("the trip moves the order with no reader", await until(async () => {
  const e = await d1(`SELECT status, ts FROM order_events WHERE order_id = '${TO}' AND source = 'trip' ORDER BY seq`);
  const c = await d1(`SELECT status, ts FROM command_events WHERE command_id = '${DC}' AND status IN ('in_progress', 'done') ORDER BY seq`);
  return e.map((x) => x.status).join() === "in_flight,delivered" && c.length === 2
    && e[0].ts === c[0].ts && e[1].ts === c[1].ts && e[1].ts - e[0].ts >= 1000;
}));
check("a read returns the stored order", (await (await get(`/v1/orders/${TO}`)).json()).status === "delivered");
```

- [ ] **Step 2: Change the two "mirrors to" checks in `e2e.mjs`** to poll the order for up to 5 s for `in_flight`, then `delivered`.
- [ ] **Step 3: Run.** `bash local-test.sh`. Expected: the new check fails; the changed checks pass (the read path still mirrors).
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run.** `bash local-test.sh`, then `grep -c mirrorOrder src/index.ts`, then `wc -l src/index.ts`. Expected: all pass; 0; not above 1,211.
- [ ] **Step 6: Document.** `README.md`, "Dispatch" step 3: the trip moves the order within about a second; reads return the stored order.
- [ ] **Step 7: Commit.** `feat(telemetry): let the trip move the order, with one writer`

---

### Task 9: The laptop pushes the telemetry radio levels

**Files:**
- Modify: `backend/ground_control/server.py` (`radio_block`, `CloudPush.payload`), `backend/ground_control/test_radio_levels.py`

**Interfaces:**
- Produces: `radio_block(radio: dict | None, now: float) -> dict | None`, next to `radio_levels`. `None` when `radio` is `None` or its `rx` is more than 5 s before `now`. Otherwise `gnd_db`, `gnd_noise`, `air_db`, `air_noise`, `rxerrors` and `age_s` (`now - rx`, 1 decimal). The payload gains `d["radio"] = radio_block(s.get("radio"), time.time())`.

- [ ] **Step 1: Write the failing checks** at the end of `test_radio_levels.py`, and raise the count in its last line to 5.

```python
lv = {"rx": 100.0, "gnd_db": 27.4, "gnd_noise": -89, "air_db": 34.7, "air_noise": -95, "rxerrors": 271}
assert radio_block(None, 100.0) is None
assert radio_block(lv, 101.2) == {"gnd_db": 27.4, "gnd_noise": -89, "air_db": 34.7, "air_noise": -95, "rxerrors": 271, "age_s": 1.2}
assert radio_block(lv, 105.1) is None
```

- [ ] **Step 2: Run** from `backend/`: `.venv/bin/python ground_control/test_radio_levels.py` (any Python with `pymavlink` and `aiohttp`). Expected: `ImportError`.
- [ ] **Step 3: Implement `radio_block`** and the payload line.
- [ ] **Step 4: Run.** Expected: `radio_levels: 5 checks passed`.
- [ ] **Step 5: Commit.** `feat(ground-control): push the telemetry radio levels to the cloud`

---

### Task 10: Whole-flow check and the deploy notes

**Files:**
- Modify: `API/README.md`

- [ ] **Step 1: Run everything.** `bash backend/cloud/telemetry-api/local-test.sh`. Expected: unit tests pass, `ALL PASS` twice.
- [ ] **Step 2: Fly the mock.** Three terminals in `API`: `npx wrangler dev --port 8787`; `node mock-drone.mjs`; `bash demo.sh`. Expected: `DELIVERED`. Note the order id it prints.
- [ ] **Step 3: Check the join the dashboard depends on.**

```bash
npx wrangler d1 execute packet-history --local --json --command "SELECT f.id, f.end_observed, f.sample_count, f.distance_m FROM orders o JOIN flights f ON f.command_id = o.command_id WHERE o.id = '<order id>'"
```

Expected: one row, `end_observed` 1, `distance_m` between 300 and 700. Paste the output into the PR body.

- [ ] **Step 4: Rewrite the README's deploy section.** The Worker deploys from this repo (`master`, root `backend/cloud/telemetry-api`), needs Workers Paid, a D1 database named `packet-history` with the migrations applied before the Worker that writes to it, and the three secrets. Remove the `packethw` steps. State the cutover rule: switch the laptop and the app only when no order is in progress; nothing is moved from the old Worker.
- [ ] **Step 5: Commit.** `docs(telemetry): describe the history database and the deploy from this repo`
- [ ] **Step 6: Update PR 26.** Write the body from the `writing-prs` template with the test output and Step 3's row. Keep the checklist current after every task, not only here. Use `gh api -X PATCH repos/DavidSRoy/packet-code/pulls/26`; `gh pr edit` fails on this machine.
- [ ] **Step 7: Stop.** The PR stays a draft until Tanner supplies the D1 `database_id` and confirms Workers Paid. Do not deploy and do not merge.

---

## After the final review (2026-11-30)

The whole-branch review changed three things this plan specified. The spec carries the current rules.

- **Task 4, flight `command_id`.** It is now the first command id seen while its trip or fly-to is in an active state, not the first non-null id. The real laptop keeps a finished trip's id until the next command; the mock clears it, which hid this.
- **Task 5, the POST path.** History work during the POST is contained: a failure is logged and skipped, and the reply, the live state and the stream go out as usual.
- **Tasks 5 and 8, the alarm.** When unforwarded command steps remain and the forward stage did not fail, the next alarm is at once, even if a D1 stage failed. The next-alarm rule moved to `sink.ts`, where the drone and order alarms share it.
- **Tasks 1 and 10, the database id.** The `packet-history` database was created on 2026-11-30 and its id is in `wrangler.jsonc`. The placeholder id in Task 1 Step 4 and the draft condition in Task 10 Step 7 describe what came before.

Follow-ups that were not built: a command step forwarded before dispatch links the command is dropped; the messages cleanup in `ingest` relies on a history column and is not contained like the history helpers; a flight close that throws is not isolated in the alarm; tests for the 24 h prune, the stale-flight close through the alarm, command expiry and the failed-trip reason; type-checking the unit tests (needs Node types).
