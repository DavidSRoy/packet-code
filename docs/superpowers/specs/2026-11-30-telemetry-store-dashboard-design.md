# Telemetry store and operations dashboard: design

Date: 2026-11-30. Status: approved on 2026-11-30. The store is planned in
`docs/superpowers/plans/2026-11-30-telemetry-history-store.md`. The dashboard
gets its own plan and branch.

## Intent

Keep a permanent, queryable record of every flight and every delivery, built
only from data the drone and the backend already produce, and show it in an
internal web dashboard, live and as history.

Two uses: internal tracking now (what flew, what happened, how the links and
the battery behaved), and the data source for delivery-app features later.

Today the cloud keeps one day of position track and the latest state. A
delivery has no record: the order holds one `updated_at`, a command row is
removed once it is a day old and a newer command arrives, and nothing ties
track points to an order.

## What exists today (the design must fit this)

| Thing | Where | Role here |
|---|---|---|
| Laptop pushes the drone state at 1 Hz | `backend/ground_control/server.py` (`CloudPush`) | The only source of telemetry. A failed POST is not retried. |
| Worker `packet-telemetry`, one Durable Object per drone with SQLite | `backend/cloud/telemetry-api/src/index.ts` | Live state, command queue, a 24 h `track` table |
| The telemetry POST reply carries the next drone command | `DroneState.ingest` / `exchange` | The path this design must never slow or fail |
| Orders, flight plans and rule-based dispatch, one global Durable Object | `Orders`, `dispatch`, `mirrorOrder` in the same file | The delivery record to extend |
| Mock drone, demo script, end-to-end test | `mock-drone.mjs`, `demo.sh`, `test/e2e.mjs` | How this is built and verified without hardware |
| Telemetry radio signal and noise | `radio_levels()` in `server.py`; shown on the laptop page only | Exists on the laptop, not pushed to the cloud yet |
| Next.js 16 on OpenNext for Cloudflare, Tailwind 4, D1 with a migrations folder | `landing/` | The stack and patterns the dashboard reuses |

## Goals

1. **Every sample is kept.** Each 1 Hz push with a drone link is stored
   permanently, with the fields that today exist only as the latest value
   (battery, GPS quality, pilot radio, trip state, box pose, radio levels).
2. **Every armed period is a flight record** with summary numbers.
3. **Every order has a timestamped trail** of its status steps, tied to the
   command and the flight that carried it. Step times are the times the thing
   happened, not the times someone looked.
4. **Flight controller messages and command status changes are kept**
   permanently.
5. **A read-only web dashboard** for signed-in team members: live drones,
   flight log, delivery log, message log.
6. **The telemetry POST is unchanged in behaviour and speed.** History can
   lag or fail; the POST and its command reply cannot.

## Non-goals (this slice)

Each of these waits until a system produces the data or the need is real:

- Camera video and snapshot history (video is best effort and not recorded).
- Gripper or box handoff events, payment, customer identity.
- Vibration, motor outputs and raw MAVLink (the laptop's `.tlog` files).
- Legal ceiling and airspace history, lights, the laptop status block.
- Commands or order actions from the dashboard. Operator actions stay in the
  operator console (`feat/ops-app`) until operators have their own sign-in.
- Alerts, notifications, per-user roles. Every signed-in user sees everything.
- Backfill of flights from before this ships.
- Changes to the customer app, the operator console branch or the shapes of
  existing API responses. `/track` keeps its 24 h window.

## Anti-goals

- A dashboard panel for data no system produces yet.
- Flight control or command delivery depending on D1 or on the dashboard.
- Flight locations in this public repo, in PR text or in screenshots. All
  evidence uses the mock drone.
- A token or secret reaching the browser.

## Constraints

- **Same account.** The telemetry Worker, the D1 database and the dashboard
  Worker must be on one Cloudflare account: D1 and service bindings do not
  cross accounts.
- **Workers Paid is required.** The free plan allows 100,000 rows written per
  day in Durable Object SQLite. This design writes about 3 rows per second per
  connected drone there (my estimate), so the limit is reached after roughly
  8 to 12 hours of connected time, and then the Durable Object's own writes
  fail, including the live state. The current code has the same exposure at
  about 14 hours.
- **D1 limits:** 10 GB per database, 100 bound parameters per statement, and a
  `batch()` call counts as one query.
- **Durable Object alarms:** one alarm per object, at-least-once, dropped
  after 6 failed retries unless the handler catches the error and sets a new
  alarm.
- **Cloudflare Access with OpenNext:** `ctx.access` is not passed to a Worker
  that has static assets, so the dashboard must verify the Access token
  itself.
- **The telemetry radio is near capacity.** No new streams from the drone.
- **Next.js 16:** `landing/AGENTS.md` applies to the dashboard too. Read the
  Next docs in `node_modules/next/dist/docs/` before writing code.
- **Code quality:** strict TypeScript with no `any` and no `as` casts in new
  code. Existing code in `index.ts` is not refactored beyond what a change
  touches. New Worker code goes in new modules; `index.ts` (1,211 lines) does
  not grow.

## Approaches

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | A D1 history database, filled from the Durable Objects by a timer, and a separate dashboard Worker that reads D1 | Two stores; history is a few seconds behind live |
| B | Keep everything in the Durable Objects; the dashboard reads through new API endpoints | One store, but every dashboard view needs a new endpoint on the Worker that carries drone commands, and questions across drones or orders need hand-written fan-out |
| Dropped | Serve the dashboard from the landing site, or from the telemetry Worker | Puts an internal tool on a public hostname; the second also ties dashboard deploys to the command path |

A was chosen by Tanner on 2026-11-30. The reasons: deliveries, flights and
samples can be joined with plain SQL in one database; the dashboard adds no
endpoints to the Worker that carries commands; the schema lives in migration
files, as in `landing/`.

## Design

```
laptop ──1 Hz POST──> telemetry Worker ──> drone Durable Object
                                             live state, command queue, buffer
                                               │ timer, every few seconds, in batches
                                               ▼
                 Orders Durable Object ──────> D1 packet-history
                                               ▲
browser ──Cloudflare Access──> dashboard Worker┤ history: SQL on D1
                                               └ live: telemetry Worker /state (service binding)
```

### 1. Telemetry Worker: buffer and copy

The Durable Objects stay the place where writes happen, in the same step as
today. A timer copies them to D1. The telemetry POST never calls D1 and never
calls another Durable Object.

- **Buffer.** The per-second rows in the drone Durable Object gain the columns
  listed under `samples` below. A row is written for every POST where the
  laptop has a drone link, with or without a GPS fix (today a row needs a
  fix). The `/track` response does not change.
- **Timer.** The POST sets the object's alarm only when none is set. The alarm
  copies rows that D1 does not have yet, in batches, then moves a cursor. It
  sets itself again while rows remain or a flight is open. It catches every
  error and sets a new alarm, so retries never run out. When a command's
  status changes, the alarm is set to fire at once, so the order follows
  within about a second (section 3).
- **Idempotent.** Every copy statement can run twice with the same result.
  The cursor moves only after D1 confirms.
- **No loss on a D1 outage.** The 24 h cleanup deletes a row only when it is
  both older than 24 h and already copied.
- **Unapplied migration.** If the D1 schema is missing, the copy fails and
  retries; the POST is unaffected.
- **History never breaks the POST.** A failure in a history helper during the
  POST is logged and skipped. The reply with its command, the live state and
  the stream go out as usual. (Added after the final review. One line is not
  covered yet: the messages cleanup in `ingest`, listed in the plan's
  follow-ups.)

### 2. Flights

A flight is one armed period of one drone.

- It **opens** at the first sample with `armed` true and a drone link, when no
  flight is open.
- It **closes** at the first later sample with `armed` false and a drone link.
  That sample belongs to the flight.
- A sample without a drone link neither opens nor closes a flight: the laptop
  is repeating old values.
- While a flight is open, every POST is stored, including those without a
  drone link. Those rows carry `link = 0` and no drone values, so a radio gap
  (rows with `link = 0`) can be told from an internet gap (no rows).
  Outside a flight, POSTs without a drone link are not stored.
- If no sample with a drone link arrives for 10 minutes during a flight, the
  flight is closed with `end_observed` false and the time of the last sample
  that had a link. This covers both a laptop that went away and a drone that
  was powered off while armed. If the drone later reports still armed, that
  is a new flight.
- The summary is computed once, at close, from the flight's own samples.
  While the flight is open its D1 row exists with empty end fields.
- A flight's `command_id` is the first command id seen in its samples while
  that trip or fly-to is in an active state. The laptop keeps reporting a
  finished trip's id until the next command, so an id beside an idle or
  arrived state does not count. This is the link from a delivery to its
  flight. (Changed after the final review; the first version took the first
  id seen in any state.)

### 3. Orders: a trail with true times

- **Events.** Every change to an order (create, status, drone, reason, plan
  filed, command linked, delete) writes an `order_events` row in the Orders
  Durable Object in the same step as the change. Its own timer copies the
  order row and the events to D1.
- **The trip drives the order, with one writer.** Today `in_flight`,
  `delivered` and `failed` are written only when someone reads the order
  (`mirrorOrder`). Their time is the read time. With no reader during the
  trip the order stays `loaded`, because `loaded` to `delivered` is not a
  legal move. Change: the drone object's timer forwards each command status
  change, in order, to the Orders object. The Orders object applies the
  existing mapping (`mirrorTarget`) and the legal moves, with the time the
  drone object saw the change. `mirrorOrder` is removed, so a read returns
  the stored order and no step can be stamped with a read time.
- The forward does not depend on D1: an order follows its trip while D1 is
  down.
- The forward is at-least-once, and applying a status twice does nothing. A
  command with no order is normal (commands sent straight to
  `/commands`); its forward is dropped.
- Effect on clients: an order's trip status is up to about a second behind
  the trip, where today it is computed on each read. The API README section
  "Reads mirror the trip" is rewritten to match.
- **Deleted orders stay in history.** `DELETE /v1/orders/<id>` still removes
  the row from the Durable Object. D1 keeps the order with `deleted_at` set.

### 4. Telemetry radio levels

The one laptop change. `CloudPush.payload()` adds a `radio` block from
`state["radio"]`: `gnd_db`, `gnd_noise`, `air_db`, `air_noise`, `rxerrors`
and its age in seconds. It is `null` on USB or SITL, and when the last report
is older than 5 s. The Worker validates it, stores it per sample, and adds a
`telemetry_radio` block to `/state` (additive).

### 5. D1 schema (`packet-history`)

Migrations live in `backend/cloud/telemetry-api/migrations/`. The telemetry
Worker is the only writer. All times are integer milliseconds since the epoch,
UTC. Units are in the column names. Exact SQL types and indexes are the
builder's.

| Table | Key | Columns |
|---|---|---|
| `drones` | `id` | `first_seen_at` |
| `samples` | `drone_id`, `ts` (Worker receive time) | `laptop_ts`, `flight_id`, `link`; position: `lat`, `lon` (filtered), `lat_fc`, `lon_fc`, `alt_msl_m`, `height_m`; motion: `vn_ms`, `ve_ms`, `vd_ms`, `hdg_deg`, `yaw_deg`, `roll_deg`, `pitch_deg`; `mode`, `armed`; battery: `batt_v`, `batt_a`, `batt_pct`, `batt_mah`; GPS: `gps_fix`, `sats`, `gps_quality`, `gps_hacc_m`, `gps_hdop`, `pos_filtered`; pilot radio: `rc_ok`, `rc_rssi`, `kill_switch_on`, `backend_switch_on`; trip: `trip_state`, `trip_command_id`, `trip_item`, `trip_items`, `flyto_state`, `flyto_command_id`; telemetry radio: `radio_gnd_db`, `radio_gnd_noise_dbm`, `radio_air_db`, `radio_air_noise_dbm`, `radio_rxerrors`; box: `box_id`, `box_tags`, `box_x_m`, `box_y_m`, `box_z_m`, `box_yaw_deg` |
| `flights` | `id` (`flt_…`) | `drone_id`, `started_at`, `ended_at`, `end_observed`, `duration_s`, `sample_count`, `max_height_m`, `max_ground_speed_ms`, `distance_m`, `batt_pct_start`, `batt_pct_end`, `mah_used`, `min_batt_v`, `gps_worst_quality`, `command_id`, `start_lat`, `start_lon`, `end_lat`, `end_lon` |
| `messages` | `drone_id`, `ts`, `text` | `severity` |
| `command_events` | `drone_id`, `seq` | `command_id`, `ts`, `action`, `pad`, `args`, `status`, `reason` |
| `orders` | `id` | `status`, `items`, `pickup`, `dropoff`, `drone_id`, `command_id`, `reason`, `flight_plan`, `created_at`, `updated_at`, `deleted_at` |
| `order_events` | `order_id`, `seq` | `ts`, `status`, `drone_id`, `command_id`, `reason`, `source` (`api`, `dispatch` or `trip`) |

The box columns are the drone's position in the lid frame (`box.drone_m`) and
`box.yaw_deg`, from the first box in view.

### 6. Dashboard (`dashboard/`, Worker `packet-dashboard`)

A new Next.js app with the same versions and layout as `landing/`.

**Bindings:** `HISTORY` (the D1 database; the dashboard only runs `SELECT`),
`TELEMETRY` (service binding to `packet-telemetry`), the secret `READ_TOKEN`,
and the Access team domain and audience as variables.

**Sign-in:** Cloudflare Access sits in front of the Worker. Every request,
pages and route handlers alike, is checked: the `Cf-Access-Jwt-Assertion`
token is verified against the team's keys and the audience with `jose`. A
missing setting or a bad token gives 403. No setting in a deployed Worker can
turn the check off. Preview URLs are off for this Worker unless Access covers
them.

**Live data:** a route handler calls the telemetry Worker's existing
`/v1/drones/<id>/state` over the service binding with the read token. The
browser polls it once a second while the tab is visible. The token stays on
the server.

**Pages.** All read-only. Every component owns its loading, error and empty
states. Lists are paged, newest first.

| Page | Shows |
|---|---|
| `/` Fleet | One card per drone in `drones`: online or offline with age, mode, armed, battery, GPS quality, trip state, link to the open flight |
| `/drones/[id]` | Live map (position, heading, home, the track of the open or last flight); battery, GPS, pilot radio and switches, telemetry radio, trip and fly-to state; recent messages |
| `/flights` | Table: start, drone, duration, max height, distance, battery used, linked delivery, whether the end was observed. Filters: drone, dates |
| `/flights/[id]` | Flown path on a map; summary; charts over time for height, ground speed, battery, GPS accuracy, telemetry radio margin and noise; mode and trip-state timeline; radio gaps and internet gaps marked; messages during the flight; link to the delivery |
| `/deliveries` | Table: created, items, pickup and dropoff, status, drone, total time. Filter: status |
| `/deliveries/[id]` | Step timeline with times and the time between steps; filed plan against the actual flight (length, time); filed route and flown path on one map; command events; failure reason |
| `/log` | Messages and command events by time. Filters: drone, severity, dates |

**Map:** Leaflet with OpenStreetMap tiles and their attribution, as the laptop
page already uses Leaflet. **Charts:** inline SVG line charts from one shared
component, no chart library. The builder loads the `visual-ui`, `writing-ui`
and `dataviz` skills for UI work and follows `Packet Design Rules.png`.

### 7. Deploy

Nothing here is done without Tanner's go-ahead for that step.

1. Confirm the account is on Workers Paid.
2. Create the D1 database and apply the migrations.
3. Deploy the telemetry Worker to that account from this repo (`master`, root
   `backend/cloud/telemetry-api`) with its three secrets. The API README
   still describes a deploy from the earlier `packethw` repo; this replaces
   it.
4. Point the laptop (`--cloud-url`) and the customer app's base URL at the new
   Worker. Nothing is moved from the old Worker: its track is at most 24 h
   old, and its orders and flight plans stay behind, in line with the
   no-backfill non-goal. Switch only when no order is in progress.
5. Deploy the dashboard Worker, set `READ_TOKEN`, turn on Access with the
   team's policy.

The API README is updated with the D1 database, the new `/state` block and
these steps.

## Testing and verification

- **Pure logic, unit tests** (`node --test`, as in `landing/`): flight open
  and close rules including both kinds of gap and the 10 minute rule, the
  flight summary, the sample-to-row mapping, the copy step (batches, a failed
  write keeps its rows, idempotent statements), the Access token check.
- **End to end, local** (`wrangler dev` with a local D1, extending
  `test/e2e.mjs`): a simulated flight gives one flight row with the right
  summary and one sample per POST; with the D1 table missing
  the POST still succeeds and the rows arrive once the table exists; an order
  reaches `in_flight` and then `delivered` with the trip's times and no read
  of the order in between. The existing "mirrors to" checks become short
  waits for the forward.
- **Laptop:** a check beside `test_radio_levels.py` for the `radio` block in
  the payload.
- **Dashboard:** verified from a production build (`opennextjs-cloudflare
  preview`), not `next dev`, on data made by the mock drone and `demo.sh`.
  Evidence is a screenshot of each page from that build, and a request without
  a valid token returning 403. The mock drone's pads are already in this
  repo and sit in the publicly announced service area, so maps of mock data
  are fine to show. Replayed flight logs are not.
- **Cannot be verified before deploy:** a real Access sign-in, and real drone
  data. The completion report says so.

## Left to the builder

- SQL types, indexes, timer interval and batch size.
- Whether the flight summary is computed in the Durable Object or by SQL.
- How the new Worker code is split into modules.
- Components, page layout and visual design within Packet's rules.
- How local development signs in. The constraint: it cannot work in a
  deployed Worker.
- How the work is split into pull requests. One concern each; a sensible cut
  is store, then dashboard shell with live and flights, then deliveries and
  log.
- **First task of the plan:** prove that the two Workers run locally with one
  shared local D1 and a working service binding. Local multi-Worker setups
  with OpenNext are the least certain part of this design.

## Calls made in this design without asking

These are the designer's choices, not decisions Tanner made. Each can be
changed before the plan is written.

1. The dashboard is read-only.
2. Telemetry radio levels are in scope, which needs one laptop change.
3. `mirrorOrder` is removed and the trip drives the order (section 3).
4. Deleted orders stay in history.
5. A flight is an armed period, with the gap rules in section 2.
6. No backfill, including orders in the currently deployed Worker.
7. Leaflet with OpenStreetMap tiles; `jose` for the Access token check.
8. Names: `dashboard/`, `packet-dashboard`, `packet-history`.

## Open items for Tanner

1. Is the Packet Cloudflare account on Workers Paid?
2. Go-ahead to deploy the telemetry Worker on the Packet account, which
   changes the URL the laptop and the customer app use. Who holds the current
   deploy and its tokens?
3. Who can sign in to the dashboard: a list of emails, or an email domain?
4. The dashboard's hostname: the `workers.dev` address, or a custom domain?

None of these blocks the build or local verification. All of them block
deploy.
