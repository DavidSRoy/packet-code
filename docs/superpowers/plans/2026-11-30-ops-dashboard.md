# Operations Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A read-only internal web dashboard that shows live drones and the flight, delivery and message history kept in the `packet-history` D1 database.

**Architecture:** A new Next.js app in `dashboard/`, deployed as its own Worker `packet-dashboard`, on the same stack as `landing/`. Server components read history with SQL through a D1 binding. A route handler reads live state from the telemetry Worker over a service binding, with the read token kept on the server. Cloudflare Access sits in front, and the app verifies the Access token on every request.

**Tech Stack:** Next.js 16.4 on OpenNext for Cloudflare 1.20, React 19, Tailwind 4, TypeScript, wrangler 4.152, Node 24 (`node --test`, `node:sqlite`), `jose`, Leaflet.

**Spec:** `docs/superpowers/specs/2026-11-30-telemetry-store-dashboard-design.md`, section 6 and the dashboard parts of 7. The store it reads is described by `docs/superpowers/plans/2026-11-30-telemetry-history-store.md` and `backend/cloud/telemetry-api/migrations/0001_history.sql`.

**Base:** this branch is cut from `tannerpham/telemetry-store-dashboard` (PR 26). Draft PR 27 is based on it. When PR 26 merges, retarget PR 27 to `master`.

Paths are relative to the repo root. `API` means `backend/cloud/telemetry-api`. `DASH` means `dashboard`.

## Global Constraints

- **Read-only.** The dashboard runs `SELECT` only, and sends no command and no order change.
- **Only real data.** Every panel shows data that exists in D1 or in `/state` today. No placeholder panel, no sample data in the app, no "coming soon".
- **No secret in the browser.** `READ_TOKEN` is used only in server code. No token, account id or real hostname in the repo.
- **Every request is checked.** The Access token is verified for pages and route handlers. A missing setting or a bad token gives 403. `ctx.access` is not available to a Worker with static assets, so the token is read from the `Cf-Access-Jwt-Assertion` header.
- **Next 16.** Before writing any Next code, read the relevant guide in `DASH/node_modules/next/dist/docs/`. Known difference: request interception is `src/proxy.ts` exporting `proxy`, not `middleware.ts`. Do not assume any other API from memory.
- **Stack parity.** Same dependency versions as `landing/package.json`. New dependencies allowed: `jose`, `leaflet`, `@types/leaflet`. Nothing else.
- **Code:** strict TypeScript, no `any`, no `as` casts (`as const` is allowed). Errors as `[Module:Function] Description — {context}`.
- **React:** one component per file, `PascalCase.tsx`; a named `Props` interface above the component; `props.x` access; `is`/`has` boolean names; `on`-prefixed handlers; early returns for loading, error and empty; complex state in a colocated hook. Every component owns its loading, error and empty states.
- **UI work** loads the `visual-ui` and `writing-ui` skills first, and `dataviz` for charts. The look follows the mockups approved in Task 2 and `Packet Design Rules.png`.
- **Server logic is pure and injected,** as in `landing/src/server/`: functions take the slice of the binding they need, so they run under `node --test`.
- **Verification runs on a production build** (`opennextjs-cloudflare build` then `preview`), never `next dev`. Ports: telemetry 8787, dashboard 8788. Never 3000 or 8650.
- **Evidence uses the mock drone only.** No flight location, replayed flight log or real coordinate in code, tests, screenshots, commits or PR text.
- **Order events are ordered by `seq`,** never by `ts`. Consecutive events can repeat a status.
- Remote Cloudflare resources, deploys and merges are Tanner's. `--local` only. Conventional commits, no attribution lines, never force-push. One `git` command per shell call.

## Shared reference

### Bindings (`DASH/wrangler.jsonc`)

| Binding | Kind | Value |
|---|---|---|
| `HISTORY` | D1 | `packet-history`, the same `database_id` as in `API/wrangler.jsonc`. No `migrations_dir`: the telemetry Worker owns the schema. |
| `TELEMETRY` | service | `packet-telemetry` |
| `WORKER_SELF_REFERENCE` | service | `packet-dashboard` (OpenNext needs it, as in `landing/`) |
| `ASSETS` | assets | `.open-next/assets` |
| `READ_TOKEN` | secret | local: `READ_TOKEN=dev-read-token` in `DASH/.dev.vars` (git-ignored) |
| `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` | vars | not set until Tanner turns Access on; without them a non-local request gets 403 |

Also `"name": "packet-dashboard"`, `"preview_urls": false`, the `compatibility_date` and flags of `landing/wrangler.jsonc`.

### Local run

The dashboard's local D1 must be the telemetry Worker's local D1. Both configs carry the same `database_id`, and the dashboard preview is started with `--persist-to ../backend/cloud/telemetry-api/.wrangler/state`.

### Seed data for query tests (`DASH/test/seed.sql`)

Times are in ms. Used by Tasks 4, 5 and 6 with these exact values.

```sql
INSERT INTO drones VALUES ('alpha', 1000), ('bravo', 2000);
INSERT INTO flights (id, drone_id, started_at, ended_at, end_observed, duration_s, sample_count, max_height_m, distance_m, batt_pct_start, batt_pct_end, mah_used, command_id)
VALUES ('flt_1', 'alpha', 10000, 90000, 1, 80, 81, 10, 342.9, 95, 93, 40, 'cmd_1'),
       ('flt_2', 'bravo', 200000, 260000, 0, 60, 30, 3, 0, 80, 79, NULL, NULL),
       ('flt_3', 'alpha', 300000, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO samples (drone_id, ts, flight_id, link, lat, lon, height_m, batt_pct, mode, armed, trip_state)
VALUES ('alpha', 10000, 'flt_1', 1, 1.0, 2.0, 0, 95, 'GUIDED', 1, 'uploading'),
       ('alpha', 11000, 'flt_1', 1, 1.0001, 2.0, 5, 95, 'GUIDED', 1, 'enroute'),
       ('alpha', 12000, 'flt_1', 0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
       ('alpha', 13000, 'flt_1', 0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
       ('alpha', 20000, 'flt_1', 1, 1.0002, 2.0, 4, 94, 'LAND', 1, 'landing');
INSERT INTO orders VALUES
 ('ord_1', 'delivered', '[{"name":"Bowl","qty":2}]', 'qfc', 'uplace', 'alpha', 'cmd_1', NULL, '{"order_id":"ord_1","drone_id":"alpha","from":"qfc","to":"uplace","route_path":[[1.0,2.0],[1.0002,2.0]],"length_m":500,"est_time_s":120,"issued_at":"x"}', 5000, 90000, NULL),
 ('ord_2', 'cancelled', '[{"name":"Wrap","qty":1}]', 'qfc', 'uplace', NULL, NULL, 'changed mind', NULL, 400000, 401000, 402000);
INSERT INTO order_events (order_id, seq, ts, status, source) VALUES
 ('ord_1', 1, 5000, 'placed', 'api'), ('ord_1', 2, 6000, 'accepted', 'api'), ('ord_1', 3, 6001, 'accepted', 'dispatch'),
 ('ord_1', 4, 6002, 'accepted', 'dispatch'), ('ord_1', 5, 7000, 'picked_up', 'api'), ('ord_1', 6, 8000, 'loaded', 'api'),
 ('ord_1', 7, 8001, 'loaded', 'dispatch'), ('ord_1', 8, 11000, 'in_flight', 'trip'), ('ord_1', 9, 90000, 'delivered', 'trip'),
 ('ord_2', 10, 400000, 'placed', 'api'), ('ord_2', 11, 401000, 'cancelled', 'api'), ('ord_2', 12, 402000, 'cancelled', 'api');
INSERT INTO command_events (drone_id, seq, command_id, ts, action, pad, status) VALUES
 ('alpha', 1, 'cmd_1', 8001, 'goto', 'uplace', 'queued'), ('alpha', 2, 'cmd_1', 11000, 'goto', 'uplace', 'in_progress'),
 ('alpha', 3, 'cmd_1', 90000, 'goto', 'uplace', 'done');
INSERT INTO messages VALUES ('alpha', 10500, 'Fence enabled', 6), ('alpha', 15000, 'GPS glitch', 2), ('bravo', 210000, 'Low battery', 4);
```

## Review Focus

1. A drone that is registered but has never flown: the fleet and drone pages show an empty state, not an error. Test in Task 4.
2. An open flight, where every summary field is `NULL`: lists and the detail page say it is in flight and show no `NaN`. Tests in Tasks 4 and 7.
3. An order whose trail repeats a status, and a deleted order: the timeline shows each step once, and the order is marked deleted. Test in Task 5.
4. A flight that ended unobserved, with a radio gap and an internet gap in its samples: both gaps are found and labelled. Test in Task 7.
5. The telemetry Worker is unreachable or rejects the token: the live route answers 502 and the page shows an error state while history still renders. Test in Task 8.

## File Structure

| File | Responsibility |
|---|---|
| `DASH/wrangler.jsonc`, `package.json`, config files, `AGENTS.md` | The app shell, copied from `landing/` and trimmed |
| `DASH/src/proxy.ts` | Runs the Access decision on every request |
| `DASH/src/server/access.ts` | Verifies an Access token; decides allow or deny |
| `DASH/src/server/history-db.ts` | The slice of D1 the queries need |
| `DASH/src/server/queries/{drones,flights,deliveries,log}.ts` | SQL, row types and mappers, one file per area |
| `DASH/src/server/live.ts` | Reads `/state` through the service binding |
| `DASH/src/lib/{timeline,gaps,format}.ts` | Pure view logic |
| `DASH/src/app/**` | Pages and the live route handler |
| `DASH/src/components/**` | Components, as the approved mockups define them |
| `DASH/test/*.test.ts`, `test/sqlite-db.ts`, `test/seed.sql` | Unit tests on real SQLite |
| `DASH/test/pages.e2e.mjs`, `DASH/local-e2e.sh` | Checks against the production build with mock data |
| `API/migrations/0002_dashboard_indexes.sql` | Indexes for the dashboard's queries |

---

### Task 1: Spike. Prove the two Workers run together locally

This task has a pass or fail result. If it fails, stop the plan and report what was tried.

**Files:**
- Create: `DASH/` shell (`package.json`, `wrangler.jsonc`, `next.config.ts`, `open-next.config.ts`, `tsconfig.json`, `postcss.config.mjs`, `eslint.config.mjs`, `.gitignore`, `AGENTS.md`, `src/app/layout.tsx`, `src/app/globals.css`), `DASH/src/app/api/spike/route.ts`, `DASH/local-e2e.sh`, `DASH/test/pages.e2e.mjs`

**Interfaces:**
- Produces: `bash dashboard/local-e2e.sh`, which later tasks extend. It applies the local D1 migrations (`npm run db:local` in `API`), starts `wrangler dev --port 8787` in `API`, starts `node mock-drone.mjs`, runs `bash demo.sh`, builds the dashboard, starts `opennextjs-cloudflare preview --port 8788 --persist-to ../backend/cloud/telemetry-api/.wrangler/state`, runs `node test/pages.e2e.mjs`, then stops everything it started and exits with the test's status.
- Produces, in `test/pages.e2e.mjs`: `BASE = "http://127.0.0.1:8788"`, `check(name, ok)`, `page(path)` (GET, returns `{ status, text }`), exit code 1 on any failure.

- [ ] **Step 1: Write the failing check** in `test/pages.e2e.mjs`.

```js
const r = await page("/api/spike");
const j = JSON.parse(r.text);
check("dashboard reads the shared D1", r.status === 200 && j.flights >= 1 && j.orders >= 1);
check("dashboard reaches the telemetry Worker", j.live.drone_id === "mock-v0" && typeof j.live.online === "boolean");
```

- [ ] **Step 2: Build the shell** from `landing/` with the bindings in Shared reference. The spike route returns `{ flights, orders, live }`: two `SELECT count(*)` on `HISTORY`, and the parsed body of `GET /v1/drones/mock-v0/state` fetched through `TELEMETRY` with `READ_TOKEN`.
- [ ] **Step 3: Write `local-e2e.sh`** and run it. Expected: both checks pass, and nothing listens on 8787 or 8788 afterwards.
- [ ] **Step 4: Prove where the request check can run.** Add a `src/proxy.ts` that answers 403 to any request whose `x-spike-deny` header is `1`. In the preview build, `curl -H "x-spike-deny: 1" http://127.0.0.1:8788/api/spike` must print 403 and a plain request 200. If `proxy.ts` does not run under OpenNext, record that and prove the same with a custom Worker entry that wraps the OpenNext handler. Task 3 uses whichever worked. Also record which host name the code sees in the request URL when the request is sent with `curl -H "Host: dash.example"`: Task 3's end-to-end check needs the Worker to see `dash.example`. If it always sees the local name, say so in the README; Task 3 then proves the deny path in unit tests only and says that in its report.
- [ ] **Step 5: Record the result** in `DASH/README.md`: the exact commands, what passed, and which request-check mechanism works.
- [ ] **Step 6: Commit.** `feat(dashboard): scaffold the app and prove the local two-Worker setup`
- [ ] **Step 7: Stop if any check failed.** Report BLOCKED with the outputs.

---

### Task 2: Mockups of the fleet page and the flight page

The look is Tanner's decision. This task ends at a stop point.

**Files:**
- Create: `docs/superpowers/specs/2026-11-30-ops-dashboard/fleet.html`, `flight.html`, `README.md`

- [ ] **Step 1: Load** the `visual-ui`, `writing-ui` and `dataviz` skills. Read `Packet Design Rules.png` and `landing/src/app/globals.css` (tokens: red `#b4432f`, ink `#111111`, mustard `#d3a13f`; fonts Libre Franklin, Atkinson Hyperlegible Next, Barlow Condensed).
- [ ] **Step 2: Build two static mockups** with the seed data's values, not invented ones. Fleet: one card per drone with every field the spec's `/` row lists, in the online and the offline state. Flight: the map, the summary, the five charts, the mode and trip timeline, a radio gap and an internet gap, the messages, the link to the delivery, and the "end not observed" state. Include the empty, loading and error state of each panel.
- [ ] **Step 3: Write `README.md`**: the component list the mockups imply (name, what it shows, its states), the shared layout (navigation between Fleet, Flights, Deliveries, Log), and every string a user reads.
- [ ] **Step 4: Screenshot both mockups** at desktop and phone widths and send them to Tanner.
- [ ] **Step 5: Commit.** `docs(dashboard): add fleet and flight mockups for approval`
- [ ] **Step 6: STOP.** Wait for Tanner's approval or changes. Tasks 9 to 13 build what he approves; update `README.md` with his changes and commit before continuing.

---

### Task 3: The Access check

**Files:**
- Create: `DASH/src/server/access.ts`, `DASH/test/access.test.ts`
- Modify: `DASH/src/proxy.ts` (or the custom entry, per Task 1 Step 4), `DASH/package.json` (`jose`; `"test": "node --test test/*.test.ts"`)

**Interfaces:**
- Produces:

```ts
export interface AccessConfig { teamDomain: string; audience: string }   // teamDomain: "https://<team>.cloudflareaccess.com"
export interface AccessUser { email: string }
/** null when the token is missing, malformed, expired, or for another issuer or audience. */
export function verifyAccess(token: string | null, config: AccessConfig, keys: JWTVerifyGetKey): Promise<AccessUser | null>;
export function isLocalHost(hostname: string): boolean;   // "localhost", "127.0.0.1", "[::1]"
/** Local host: allow. No config: deny. Otherwise allow only with a valid token. */
export function accessDecision(url: string, token: string | null, config: AccessConfig | null, keys: JWTVerifyGetKey): Promise<"allow" | "deny">;
```

`proxy.ts` reads `Cf-Access-Jwt-Assertion`, builds the config from `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` (either missing gives `null`), resolves keys from `<teamDomain>/cdn-cgi/access/certs`, and answers 403 on `deny`. A deployed Worker cannot be reached on a local host name, which is why the local rule is safe; say so in a comment.

- [ ] **Step 1: Write the failing tests.** Make an RS256 key pair with `jose` in the test, sign tokens with `SignJWT`, and pass `createLocalJWKSet` as `keys`. `CFG = { teamDomain: "https://team.example", audience: "aud-1" }`.

```ts
test("a valid token gives the user", async () => assert.deepEqual(await verifyAccess(await token({}), CFG, keys), { email: "a@example.com" }));
test("wrong audience, wrong issuer, expired, missing and garbage give null", async () => {
  assert.equal(await verifyAccess(await token({ aud: "other" }), CFG, keys), null);
  assert.equal(await verifyAccess(await token({ iss: "https://evil.example" }), CFG, keys), null);
  assert.equal(await verifyAccess(await token({ exp: "-1m" }), CFG, keys), null);
  assert.equal(await verifyAccess(null, CFG, keys), null);
  assert.equal(await verifyAccess("not.a.jwt", CFG, keys), null);
});
test("the decision fails closed", async () => {
  assert.equal(await accessDecision("https://dash.example/flights", null, CFG, keys), "deny");
  assert.equal(await accessDecision("https://dash.example/flights", await token({}), null, keys), "deny");
  assert.equal(await accessDecision("https://dash.example/flights", await token({}), CFG, keys), "allow");
  assert.equal(await accessDecision("http://127.0.0.1:8788/flights", null, null, keys), "allow");
  assert.equal(await accessDecision("http://localhost.evil.example/", null, null, keys), "deny");
});
```

- [ ] **Step 2: Run.** `npm test` in `DASH`. Expected: fails, module not found.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Add to `pages.e2e.mjs`:** a request to `http://127.0.0.1:8788/` sent with `node:http` and the header `Host: dash.example` gets 403 (`fetch` cannot set `Host`). Skip this check only if Task 1 recorded that the Worker never sees that host name. Run `npm test` and `bash local-e2e.sh`. Expected: all pass.
- [ ] **Step 5: Commit.** `feat(dashboard): verify the Access token on every request`

---

### Task 4: Indexes, the SQLite test harness, drone and flight queries

**Files:**
- Create: `API/migrations/0002_dashboard_indexes.sql`, `DASH/src/server/history-db.ts`, `DASH/src/server/queries/drones.ts`, `DASH/src/server/queries/flights.ts`, `DASH/test/sqlite-db.ts`, `DASH/test/seed.sql`, `DASH/test/queries-flights.test.ts`

**Interfaces:**
- Produces:

```ts
// history-db.ts — D1Database satisfies it structurally
export interface HistoryDb { prepare(sql: string): { bind(...v: (string | number | null)[]): { all<T>(): Promise<{ results: T[] }> } } }
// test/sqlite-db.ts — node:sqlite in memory, with both migration files and seed.sql applied
export function openSeededDb(): HistoryDb;
export function openEmptyDb(): HistoryDb;
// queries/drones.ts
export interface DroneSummary { id: string; first_seen_at: number; open_flight_id: string | null; last_flight_at: number | null }
export function listDrones(db: HistoryDb): Promise<DroneSummary[]>;
export function getDrone(db: HistoryDb, id: string): Promise<DroneSummary | null>;
// queries/flights.ts
export const PAGE_SIZE = 50, SAMPLE_LIMIT = 20000;
export interface FlightFilter { droneId: string | null; from: number | null; to: number | null; before: number | null }
export interface FlightRow { /* every flights column */ order_id: string | null }
export interface FlightSample { ts: number; link: number; lat: number | null; lon: number | null; height_m: number | null; vn_ms: number | null; ve_ms: number | null;
  batt_pct: number | null; batt_v: number | null; batt_a: number | null; gps_quality: string | null; gps_hacc_m: number | null; mode: string | null;
  trip_state: string | null; radio_gnd_db: number | null; radio_gnd_noise_dbm: number | null; radio_air_db: number | null; radio_air_noise_dbm: number | null }
export function listFlights(db: HistoryDb, f: FlightFilter): Promise<{ rows: FlightRow[]; nextBefore: number | null }>;
export function getFlight(db: HistoryDb, id: string): Promise<FlightRow | null>;
export function latestFlightOf(db: HistoryDb, droneId: string): Promise<FlightRow | null>;
export function flightSamples(db: HistoryDb, flightId: string): Promise<{ rows: FlightSample[]; isTruncated: boolean }>;
export function flightMessages(db: HistoryDb, droneId: string, from: number, to: number): Promise<{ ts: number; severity: number; text: string }[]>;
```

The SQL. Optional filters are added as fixed clauses with bound values; never build SQL from input text.

```sql
-- 0002_dashboard_indexes.sql
CREATE INDEX flights_started ON flights (started_at);
CREATE INDEX flights_command ON flights (command_id) WHERE command_id IS NOT NULL;
CREATE INDEX orders_created ON orders (created_at);
CREATE INDEX orders_status_created ON orders (status, created_at);
CREATE INDEX orders_command ON orders (command_id) WHERE command_id IS NOT NULL;
CREATE INDEX command_events_command ON command_events (command_id, seq);
CREATE INDEX command_events_ts ON command_events (ts);
CREATE INDEX messages_ts ON messages (ts);

-- listDrones (getDrone adds WHERE d.id = ?1)
SELECT d.id, d.first_seen_at,
  (SELECT f.id FROM flights f WHERE f.drone_id = d.id AND f.ended_at IS NULL ORDER BY f.started_at DESC LIMIT 1) AS open_flight_id,
  (SELECT max(f.started_at) FROM flights f WHERE f.drone_id = d.id) AS last_flight_at
FROM drones d ORDER BY d.id;

-- listFlights: clauses f.drone_id = ?, f.started_at >= ? (from), f.started_at < ? (to), f.started_at < ? (before)
SELECT f.*, (SELECT o.id FROM orders o WHERE o.command_id = f.command_id) AS order_id
FROM flights f /* WHERE … */ ORDER BY f.started_at DESC LIMIT 51;   -- 51 = PAGE_SIZE + 1; the extra row sets nextBefore

-- getFlight: same SELECT, WHERE f.id = ?1.  latestFlightOf: WHERE f.drone_id = ?1 ORDER BY f.started_at DESC LIMIT 1
-- flightSamples: the FlightSample columns FROM samples WHERE flight_id = ?1 ORDER BY ts LIMIT 20001
-- flightMessages:
SELECT ts, severity, text FROM messages WHERE drone_id = ?1 AND ts >= ?2 AND ts <= ?3 ORDER BY ts;
```

- [ ] **Step 1: Write the failing tests** on `openSeededDb()` and `openEmptyDb()`.

```ts
test("drones with their open and last flight", async () => {
  assert.deepEqual(await listDrones(db), [
    { id: "alpha", first_seen_at: 1000, open_flight_id: "flt_3", last_flight_at: 300000 },
    { id: "bravo", first_seen_at: 2000, open_flight_id: null, last_flight_at: 200000 }]);
  assert.equal(await getDrone(db, "nope"), null);
});
test("an empty database gives empty results, not errors", async () => {
  assert.deepEqual(await listDrones(empty), []);
  assert.deepEqual(await listFlights(empty, NONE), { rows: [], nextBefore: null });
  assert.equal(await latestFlightOf(empty, "alpha"), null);
});
test("flights newest first, with the delivery they carried", async () => {
  const { rows, nextBefore } = await listFlights(db, NONE);
  assert.deepEqual(rows.map((r) => [r.id, r.order_id]), [["flt_3", null], ["flt_2", null], ["flt_1", "ord_1"]]);
  assert.equal(nextBefore, null);
  assert.deepEqual((await listFlights(db, { ...NONE, droneId: "bravo" })).rows.map((r) => r.id), ["flt_2"]);
  assert.deepEqual((await listFlights(db, { ...NONE, from: 100000, to: 250000 })).rows.map((r) => r.id), ["flt_2"]);
  assert.deepEqual((await listFlights(db, { ...NONE, before: 200000 })).rows.map((r) => r.id), ["flt_1"]);
});
test("an open flight has null summary fields", async () => {
  const f = await getFlight(db, "flt_3");
  assert.deepEqual([f?.ended_at, f?.end_observed, f?.duration_s, f?.distance_m], [null, null, null, null]);
});
test("samples and messages of a flight", async () => {
  const s = await flightSamples(db, "flt_1");
  assert.deepEqual([s.rows.length, s.isTruncated, s.rows[2].link, s.rows[2].lat], [5, false, 0, null]);
  assert.deepEqual((await flightMessages(db, "alpha", 10000, 90000)).map((m) => m.text), ["Fence enabled", "GPS glitch"]);
});
test("the two large tables are read through an index", () => {
  assert.match(plan(SQL.flightSamples), /INDEX samples_flight/);
  assert.match(plan(SQL.flightMessages), /USING PRIMARY KEY/);
});
```

`NONE` is the filter with every field `null`. `plan(sql)` comes from `test/sqlite-db.ts` and returns the `EXPLAIN QUERY PLAN` detail lines joined by newlines. `SQL` is exported from `queries/flights.ts` and holds its statements by name.

- [ ] **Step 2: Run.** `npm test`. Expected: fails, modules not found.
- [ ] **Step 3: Implement** the migration, the harness and the queries. `nextBefore` is the `started_at` of the last row returned when a 51st row exists.
- [ ] **Step 4: Run.** `npm test` in `DASH`; `bash local-test.sh` in `API` (the migration must apply locally and the store's suite must stay green). Expected: all pass.
- [ ] **Step 5: Commit.** `feat(dashboard): query drones and flights, with the indexes they need`

---

### Task 5: Delivery queries and the step timeline

**Files:**
- Create: `DASH/src/server/queries/deliveries.ts`, `DASH/src/lib/timeline.ts`, `DASH/test/queries-deliveries.test.ts`, `DASH/test/timeline.test.ts`

**Interfaces:**
- Consumes: `HistoryDb`, `openSeededDb`, `FlightRow`, `PAGE_SIZE` (Task 4).
- Produces:

```ts
export interface Delivery { id: string; status: string; items: { name: string; qty: number }[]; pickup: string; dropoff: string; drone_id: string | null;
  command_id: string | null; reason: string | null; plan: { route_path: number[][] | null; length_m: number | null; est_time_s: number | null } | null;
  created_at: number; updated_at: number; deleted_at: number | null }
export interface OrderEvent { seq: number; ts: number; status: string; source: string; reason: string | null }
export interface CommandStep { seq: number; ts: number; status: string; reason: string | null; action: string; pad: string | null }
export function listDeliveries(db: HistoryDb, f: { status: string | null; before: number | null }): Promise<{ rows: Delivery[]; nextBefore: number | null }>;
export function getDelivery(db: HistoryDb, id: string): Promise<Delivery | null>;
export function deliveryEvents(db: HistoryDb, orderId: string): Promise<OrderEvent[]>;        // ORDER BY seq
export function deliveryFlight(db: HistoryDb, commandId: string): Promise<FlightRow | null>;  // WHERE command_id = ?1 ORDER BY started_at LIMIT 1
export function commandSteps(db: HistoryDb, commandId: string): Promise<CommandStep[]>;       // ORDER BY seq
// lib/timeline.ts
export interface Step { status: string; ts: number; source: string; reason: string | null; sincePreviousMs: number | null }
/** One step per run of equal status, taking the first event of the run. Input is in seq order. */
export function collapseSteps(events: OrderEvent[]): Step[];
```

`items` and `flight_plan` are JSON text in D1. Parse into `unknown` and narrow with type guards; a value that does not match gives `[]` or `null`.

```sql
-- listDeliveries: clauses o.status = ?, o.created_at < ? (before)
SELECT * FROM orders o /* WHERE … */ ORDER BY o.created_at DESC LIMIT 51;
SELECT seq, ts, status, source, reason FROM order_events WHERE order_id = ?1 ORDER BY seq;
SELECT seq, ts, status, reason, action, pad FROM command_events WHERE command_id = ?1 ORDER BY seq;
```

- [ ] **Step 1: Write the failing tests.**

```ts
test("deliveries newest first, deleted ones included and marked", async () => {
  const { rows } = await listDeliveries(db, { status: null, before: null });
  assert.deepEqual(rows.map((r) => [r.id, r.deleted_at]), [["ord_2", 402000], ["ord_1", null]]);
  assert.deepEqual((await listDeliveries(db, { status: "delivered", before: null })).rows.map((r) => r.id), ["ord_1"]);
});
test("a delivery with its plan, its flight and its command", async () => {
  const d = await getDelivery(db, "ord_1");
  assert.deepEqual([d?.items[0].qty, d?.plan?.length_m, d?.plan?.est_time_s], [2, 500, 120]);
  assert.equal((await deliveryFlight(db, "cmd_1"))?.id, "flt_1");
  assert.deepEqual((await commandSteps(db, "cmd_1")).map((s) => s.status), ["queued", "in_progress", "done"]);
  assert.equal((await getDelivery(db, "ord_2"))?.plan, null);
});
test("repeated statuses collapse to one step each", async () => {
  const steps = collapseSteps(await deliveryEvents(db, "ord_1"));
  assert.deepEqual(steps.map((s) => s.status), ["placed", "accepted", "picked_up", "loaded", "in_flight", "delivered"]);
  assert.deepEqual(steps.map((s) => s.sincePreviousMs), [null, 1000, 1000, 1000, 3000, 79000]);
  assert.deepEqual([steps[1].source, steps[4].source], ["api", "trip"]);
  assert.deepEqual(collapseSteps([]), []);
});
```

- [ ] **Step 2: Run.** `npm test`. Expected: fails.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** `npm test`. Expected: all pass.
- [ ] **Step 5: Commit.** `feat(dashboard): query deliveries and build the step timeline`

---

### Task 6: Log query

**Files:**
- Create: `DASH/src/server/queries/log.ts`, `DASH/test/queries-log.test.ts`

**Interfaces:**
- Produces:

```ts
export interface LogRow { kind: "message" | "command"; drone_id: string; ts: number; severity: number | null; text: string; command_id: string | null; status: string | null }
export interface LogFilter { droneId: string | null; maxSeverity: number | null; from: number | null; to: number | null; before: number | null }
export const LOG_PAGE = 100;
export function listLog(db: HistoryDb, f: LogFilter): Promise<{ rows: LogRow[]; nextBefore: number | null }>;
```

Severity runs 0 (emergency) to 7 (debug), so "at least warning" is `maxSeverity: 4`. A severity filter hides command rows.

```sql
SELECT 'message' AS kind, drone_id, ts, severity, text, NULL AS command_id, NULL AS status FROM messages /* WHERE … */
UNION ALL
SELECT 'command', drone_id, ts, NULL, coalesce(reason, ''), command_id, status FROM command_events /* WHERE … */
ORDER BY ts DESC, kind LIMIT 101;
```

- [ ] **Step 1: Write the failing tests.**

```ts
test("messages and command steps merged, newest first", async () => {
  const { rows } = await listLog(db, NONE);
  assert.deepEqual(rows.map((r) => [r.kind, r.ts]), [["message", 210000], ["command", 90000], ["message", 15000], ["command", 11000], ["message", 10500], ["command", 8001]]);
  assert.deepEqual([rows[1].status, rows[1].command_id], ["done", "cmd_1"]);
});
test("filters", async () => {
  assert.deepEqual((await listLog(db, { ...NONE, droneId: "bravo" })).rows.map((r) => r.text), ["Low battery"]);
  assert.deepEqual((await listLog(db, { ...NONE, maxSeverity: 4 })).rows.map((r) => r.text), ["Low battery", "GPS glitch"]);
  assert.deepEqual((await listLog(db, { ...NONE, from: 9000, to: 12000 })).rows.map((r) => r.ts), [11000, 10500]);
  assert.deepEqual((await listLog(db, { ...NONE, before: 11000 })).rows.map((r) => r.ts), [10500, 8001]);
});
```

- [ ] **Step 2: Run.** Expected: fails.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** `npm test`. Expected: all pass.
- [ ] **Step 5: Commit.** `feat(dashboard): query the merged message and command log`

---

### Task 7: Gaps, segments and formatting

**Files:**
- Create: `DASH/src/lib/gaps.ts`, `DASH/src/lib/format.ts`, `DASH/test/gaps.test.ts`, `DASH/test/format.test.ts`
- Modify: `DASH/src/lib/timeline.ts`, `DASH/test/timeline.test.ts`

**Interfaces:**
- Produces:

```ts
export const INTERNET_GAP_MS = 3000;
export interface Gap { kind: "radio" | "internet"; from: number; to: number }
/** radio: a run of samples with link 0, from the first to the last of the run.
 *  internet: two neighbouring samples more than INTERNET_GAP_MS apart. Input is in ts order. */
export function findGaps(samples: { ts: number; link: number }[]): Gap[];
// timeline.ts
export interface Segment { value: string; from: number; to: number }
/** Runs of equal values of one field. Samples with a null value are skipped. A run ends at the ts of the next sample
 *  with a different value, or at its own last ts when it is the last run. */
export function segments(samples: { ts: number; value: string | null }[]): Segment[];
// format.ts — null gives "—"
export function formatDuration(seconds: number | null): string;   // 45 → "45 s", 75 → "1 min 15 s", 3725 → "1 h 2 min"
export function formatDistance(metres: number | null): string;    // 342.9 → "343 m", 1520 → "1.5 km"
export function formatPercentUsed(start: number | null, end: number | null): string;   // 95, 93 → "2%"
```

The wording of these strings is checked against `writing-ui` and the approved mockups; change the tests with the strings.

- [ ] **Step 1: Write the failing tests.**

```ts
test("a radio gap and an internet gap", () => {
  const s = [{ ts: 10000, link: 1 }, { ts: 11000, link: 1 }, { ts: 12000, link: 0 }, { ts: 13000, link: 0 }, { ts: 20000, link: 1 }];
  assert.deepEqual(findGaps(s), [{ kind: "radio", from: 12000, to: 13000 }, { kind: "internet", from: 13000, to: 20000 }]);
  assert.deepEqual(findGaps([]), []);
  assert.deepEqual(findGaps([{ ts: 1, link: 0 }]), [{ kind: "radio", from: 1, to: 1 }]);
});
test("segments", () => {
  assert.deepEqual(segments([{ ts: 1, value: "GUIDED" }, { ts: 2, value: "GUIDED" }, { ts: 3, value: null }, { ts: 4, value: "LAND" }]),
    [{ value: "GUIDED", from: 1, to: 4 }, { value: "LAND", from: 4, to: 4 }]);
});
test("formatting never shows NaN", () => {
  assert.deepEqual([formatDuration(45), formatDuration(75), formatDuration(3725), formatDuration(null)], ["45 s", "1 min 15 s", "1 h 2 min", "—"]);
  assert.deepEqual([formatDistance(342.9), formatDistance(1520), formatDistance(0), formatDistance(null)], ["343 m", "1.5 km", "0 m", "—"]);
  assert.deepEqual([formatPercentUsed(95, 93), formatPercentUsed(null, 93)], ["2%", "—"]);
});
```

- [ ] **Step 2: Run.** Expected: fails.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** `npm test`. Expected: all pass.
- [ ] **Step 5: Commit.** `feat(dashboard): find link gaps and format flight numbers`

---

### Task 8: Live state route and hook

**Files:**
- Create: `DASH/src/server/live.ts`, `DASH/src/app/api/live/[id]/route.ts`, `DASH/src/components/live/useLiveState.ts`, `DASH/test/live.test.ts`
- Delete: `DASH/src/app/api/spike/route.ts` and its two checks in `pages.e2e.mjs`

**Interfaces:**
- Produces:

```ts
export const DRONE_ID = /^[a-z0-9-]{1,32}$/;
export interface LiveFetcher { fetch(url: string, init: { headers: Record<string, string> }): Promise<{ status: number; text(): Promise<string> }> }
/** 400 for a bad id; the telemetry body with 200; 502 when the telemetry Worker throws or answers anything but 200. */
export function fetchLiveState(telemetry: LiveFetcher, readToken: string, droneId: string): Promise<{ status: 200 | 400 | 502; body: string }>;
// useLiveState.ts (client): polls /api/live/<id> every 1000 ms while the tab is visible
export type LiveState = { phase: "loading" } | { phase: "error" } | { phase: "ready"; state: DroneState; receivedAt: number };
export function useLiveState(droneId: string): LiveState;
```

`DroneState` is a type for the fields of `/state` the pages use (see `API/README.md`), narrowed from `unknown` by a guard. The route answers with `Cache-Control: no-store`. It calls `https://telemetry/v1/drones/<id>/state` with `Authorization: Bearer <READ_TOKEN>`.

- [ ] **Step 1: Write the failing tests.**

```ts
test("asks the telemetry Worker with the read token", async () => {
  const calls: [string, string][] = [];
  const t = { fetch: async (url: string, init: { headers: Record<string, string> }) => { calls.push([url, init.headers.Authorization]); return { status: 200, text: async () => '{"online":true}' }; } };
  assert.deepEqual(await fetchLiveState(t, "tok", "packet-v0"), { status: 200, body: '{"online":true}' });
  assert.deepEqual(calls, [["https://telemetry/v1/drones/packet-v0/state", "Bearer tok"]]);
});
test("a bad id never reaches the telemetry Worker", async () => {
  let called = false;
  const t = { fetch: async () => { called = true; return { status: 200, text: async () => "" }; } };
  assert.equal((await fetchLiveState(t, "tok", "../orders")).status, 400);
  assert.equal(called, false);
});
test("an unreachable or refusing telemetry Worker gives 502", async () => {
  assert.equal((await fetchLiveState({ fetch: async () => { throw new Error("down"); } }, "tok", "packet-v0")).status, 502);
  assert.equal((await fetchLiveState({ fetch: async () => ({ status: 401, text: async () => "" }) }, "tok", "packet-v0")).status, 502);
});
```

- [ ] **Step 2: Run.** Expected: fails.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Add to `pages.e2e.mjs`:** `/api/live/mock-v0` gives 200 with `drone_id` `mock-v0`; `/api/live/BAD_ID` gives 400; the response body does not contain `dev-read-token`. Run `npm test` and `bash local-e2e.sh`. Expected: all pass.
- [ ] **Step 5: Commit.** `feat(dashboard): read live drone state through the service binding`

---

### Task 9: Shared components

Builds exactly the components listed in the approved `docs/superpowers/specs/2026-11-30-ops-dashboard/README.md`. Load `visual-ui`, `writing-ui` and `dataviz` first.

**Files:**
- Create: `DASH/src/components/**` as that README names them; at least the app shell with navigation, a line chart, a map, a status label, a table, and the loading, error and empty states
- Modify: `DASH/src/app/layout.tsx`, `DASH/src/app/globals.css`

Decisions:

- **Chart:** one inline SVG line chart component, no library. It takes points `{ t: number; v: number | null }[]`, breaks the line at `null`, and can draw shaded bands for gaps. The line breaking is a pure function in `DASH/src/lib/chart.ts`: `chartRuns(points: { t: number; v: number | null }[]): { t: number; v: number }[][]`.
- **Map:** one client component on Leaflet with OpenStreetMap tiles (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) and the attribution `© OpenStreetMap contributors`. Leaflet is imported inside an effect, because it needs `window`. Use circle markers and polylines only, since Leaflet's default marker images do not survive bundling.
- **Fonts and tokens:** the same three fonts and colour tokens as `landing/`.

- [ ] **Step 1: Write the failing test** in `DASH/test/chart.test.ts`. The components themselves are proven by the pages that use them (Tasks 10 to 13).

```ts
test("the line breaks at missing values", () => {
  assert.deepEqual(chartRuns([{ t: 1, v: 1 }, { t: 2, v: null }, { t: 3, v: 3 }, { t: 4, v: 4 }]), [[{ t: 1, v: 1 }], [{ t: 3, v: 3 }, { t: 4, v: 4 }]]);
  assert.deepEqual(chartRuns([{ t: 1, v: null }]), []);
  assert.deepEqual(chartRuns([]), []);
});
```

- [ ] **Step 2: Run.** `npm test`. Expected: fails, module not found.
- [ ] **Step 3: Implement** `chartRuns`, the components and the shell.
- [ ] **Step 4: Run.** `npm test`, `npm run lint`, `npx tsc --noEmit`, `bash local-e2e.sh`. Expected: all pass.
- [ ] **Step 5: Commit.** `feat(dashboard): add the shared shell, chart, map and state components`

---

### Task 10: Fleet page and drone page

**Files:**
- Create: `DASH/src/app/page.tsx`, `DASH/src/app/drones/[id]/page.tsx`, and their page-level components

**Interfaces:**
- Consumes: `listDrones`, `getDrone`, `latestFlightOf`, `flightSamples` (Task 4); `useLiveState` (Task 8); components (Task 9).

`/` shows one card per drone from `listDrones`: online or offline with age, mode, armed, battery, GPS quality, trip state (all from live state), and a link to the open flight. `/drones/[id]` shows the live map (position, heading, home, and the track of the open or last flight from `flightSamples`), battery, GPS, pilot radio and switches, telemetry radio, trip and fly-to state, and the recent messages from live state. An unknown drone id gives the framework's not-found page.

- [ ] **Step 1: Write the failing checks** in `pages.e2e.mjs`: `/` is 200 and contains `mock-v0`; `/drones/mock-v0` is 200 and contains `mock-v0`; `/drones/no-such-drone` is 404.
- [ ] **Step 2: Run.** `bash local-e2e.sh`. Expected: the new checks fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** `bash local-e2e.sh`. Then, with the preview still serving mock data, screenshot both pages with the `agent-browser` CLI and compare them with the approved mockups. Expected: checks pass; the live fields update each second.
- [ ] **Step 5: Commit.** `feat(dashboard): add the fleet and drone pages`

---

### Task 11: Flight list and flight detail

**Files:**
- Create: `DASH/src/app/flights/page.tsx`, `DASH/src/app/flights/[id]/page.tsx`, and their page-level components

**Interfaces:**
- Consumes: `listFlights`, `getFlight`, `flightSamples`, `flightMessages` (Task 4); `findGaps`, `segments`, formatters (Task 7); components (Task 9).

The list is a table (start, drone, duration, max height, distance, battery used, linked delivery, whether the end was observed), filtered by drone and dates through query parameters, paged with `before`. The detail page shows the flown path, the summary, charts over time for height, ground speed, battery, GPS accuracy, and telemetry radio margin and noise, the mode and trip-state timelines from `segments`, the radio and internet gaps from `findGaps`, the messages during the flight, and the link to the delivery. An open flight says it is in flight. A flight with `end_observed = 0` says its end was not observed. When `isTruncated` is true the page says so.

- [ ] **Step 1: Write the failing checks.** The script finds the mock flight by fetching `/flights` and reading the first `href="/flights/flt_…"` in the page. Checks: `/flights` is 200 and has such a link; that page is 200 and contains `343 m`; `/flights/flt_nope` is 404.
- [ ] **Step 2: Run.** Expected: the new checks fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `bash local-e2e.sh`, then screenshot both pages and compare with the approved flight mockup.
- [ ] **Step 5: Commit.** `feat(dashboard): add the flight log and the flight page`

---

### Task 12: Delivery list and delivery detail

**Files:**
- Create: `DASH/src/app/deliveries/page.tsx`, `DASH/src/app/deliveries/[id]/page.tsx`, and their page-level components

**Interfaces:**
- Consumes: Task 5's queries and `collapseSteps`; `flightSamples` (Task 4); formatters (Task 7); components (Task 9).

The list is a table (created, items, pickup and dropoff, status, drone, total time), filtered by status, paged with `before`; a deleted order is marked. The detail page shows the step timeline with times and the time between steps, the filed plan against the actual flight (length against distance, estimated against actual duration), the filed route and the flown path on one map, the command steps, and the failure reason when there is one. An order with no flight yet shows no flight section.

- [ ] **Step 1: Write the failing checks.** `/deliveries` is 200 and has a link to `/deliveries/ord_…`; that page is 200 and contains the six step names in order with `delivered` last; `/deliveries/ord_nope` is 404.
- [ ] **Step 2: Run.** Expected: the new checks fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `bash local-e2e.sh`, then screenshot both pages.
- [ ] **Step 5: Commit.** `feat(dashboard): add the delivery log and the delivery page`

---

### Task 13: Log page

**Files:**
- Create: `DASH/src/app/log/page.tsx` and its page-level components

**Interfaces:**
- Consumes: `listLog` (Task 6); components (Task 9).

Messages and command steps by time, newest first, filtered by drone, severity and dates through query parameters, paged with `before`.

- [ ] **Step 1: Write the failing checks.** `/log` is 200 and contains a command step `done`; `/log?drone=no-such-drone` is 200 and shows the empty state's text from the approved README.
- [ ] **Step 2: Run.** Expected: the new checks fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `bash local-e2e.sh`, then screenshot the page.
- [ ] **Step 5: Commit.** `feat(dashboard): add the message and command log page`

---

### Task 14: Whole-flow verification and the deploy notes

**Files:**
- Modify: `DASH/README.md`

- [ ] **Step 1: Run everything.** `npm test`, `npm run lint` and `npx tsc --noEmit` in `DASH`; `bash dashboard/local-e2e.sh`; `bash backend/cloud/telemetry-api/local-test.sh`. Expected: all pass.
- [ ] **Step 2: Check nothing leaks.** In `DASH/.open-next/assets`, `grep -r "dev-read-token"` finds nothing.
- [ ] **Step 3: Screenshot every page** from the production build on mock data, at desktop and phone widths, with `agent-browser`. Save them under `docs/superpowers/specs/2026-11-30-ops-dashboard/evidence/`.
- [ ] **Step 4: Write `DASH/README.md`:** what the dashboard shows; the local run; the bindings; and the deploy steps, none of which is run: apply migration `0002` with `--remote`; deploy the Worker from `master`, root `dashboard`; set the `READ_TOKEN` secret; turn on Cloudflare Access for the Worker and set `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD`; confirm a signed-out request gets the Access sign-in page.
- [ ] **Step 5: Commit.** `docs(dashboard): describe the dashboard, its local run and its deploy`
- [ ] **Step 6: Update PR 27** from the `writing-prs` template with the test output and the screenshots. Use `gh api -X PATCH`; `gh pr edit` fails on this machine.
- [ ] **Step 7: Stop.** Not verified before deploy: a real Access sign-in and real drone data. Do not deploy and do not merge.
