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
const CMD = { Authorization: "Bearer dev-command-token", "Content-Type": "application/json" };
const item = { name: "Bowl", qty: 2 };
// Telemetry from a laptop that runs trips: the drone sits at a pad and reports its trip state.
const dTel = (mission) => ({ ts: Date.now(), link: true, lat: 47.6625, lon: -122.2950, batt_pct: 80,
  autonomy: { sa_on: true, pad: "qfc",
    pads: { qfc: { name: "QFC", lat: 47.6625, lon: -122.2950 }, uplace: { name: "UPLACE", lat: 47.664, lon: -122.299 } },
    can_goto: ["uplace"], mission: { state: "idle", ...(mission ?? {}) } } });
/** An order on drone `droneId`, taken to loaded; returns the order id and the trip command dispatch released. */
async function loadedOrder(droneId) {
  await post(tel(droneId), dTel());
  await post(`/v1/drones/${droneId}/routes`, { pads: { qfc: { name: "QFC", lat: 47.6625, lon: -122.2950 } },
    routes: [{ from: "qfc", to: "uplace", approved: true, path: [[47.6625, -122.2950], [47.664, -122.299]], length_m: 500, est_time_s: 120 }] });
  const id = (await (await post("/v1/orders", { items: [item], pickup: "qfc", dropoff: "uplace" }, RD)).json()).id;
  await patch(`/v1/orders/${id}`, { status: "accepted", drone_id: droneId });
  await patch(`/v1/orders/${id}`, { status: "picked_up" });
  return { id, cmd: (await (await patch(`/v1/orders/${id}`, { status: "loaded" })).json()).command_id };
}

const tables = (await d1("SELECT name FROM sqlite_master WHERE type = 'table'")).map((r) => r.name);
for (const t of ["drones", "samples", "flights", "messages", "command_events", "orders", "order_events"])
  check(`history table ${t}`, tables.includes(t));

const H = `hist-${Date.now() % 1e6}`;
const sample = (i, over = {}) => ({ ts: Date.now(), link: true, lat: 37.7749 + i * 1e-5, lon: -122.4194, alt_msl: 30, height: 1.0 + i,
  vn: 0.5, ve: 0, vd: -0.1, hdg: 317, roll: 0.5, pitch: -0.2, mode: "GUIDED", armed: true, batt_v: 24.6, batt_a: 18.2,
  batt_pct: 80 - i, batt_mah: [100, 110, 125, 130][i], batt_min: 8.4, gps_fix: 3, sats: 18, home_lat: 37.7749, home_lon: -122.4194,
  yaw: 181.5, batt_cap: 6500, batt_min_basis: "flight", rc_ok: true, rssi: 200, sd_stop: false, sa_on: true,
  fence_on: true, fence_r: 50, camera_live: false,
  lat_fc: 37.7752, lon_fc: -122.4194, gps_q: "bad", gps_why: ["6 sats", "jump filtered"], gps_hdop: 2.5, gps_hacc: 12.3, pos_filtered: true,
  box_camera: { source: "radio", age_s: 0.3, box: { id: 1, tags: null, ntags: 2, px_per_cell: 28.6,
    drone_m: [0.21, -0.01, 0.27], camera_m: [null, null, 0.24], yaw_deg: 179.8, tilt_deg: 3.5 } },
  radio: { gnd_db: 27.4, gnd_noise: -89, air_db: 34.7, air_noise: -95, rxerrors: 271, age_s: 0.4 },
  messages: [{ ts: T0 + i, sev: 4, text: `msg ${i}` }], ...over });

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

// D1 outage: the POST still succeeds, a trip still moves its order, and the rows arrive later
const O = `outage-${Date.now() % 1e6}`, OT = `outage-trip-${Date.now() % 1e6}`;
const OFF = ["samples", "orders", "order_events", "command_events"];
let OO = null;
try {
  for (const t of OFF) await d1(`ALTER TABLE ${t} RENAME TO ${t}_off`);
  const r1 = await post(tel(O), sample(0, { armed: false })), r2 = await post(tel(O), sample(1, { armed: false }));
  check("POST succeeds while D1 fails", r1.ok && r2.ok);
  check("live state still updates", (await (await get(`/v1/drones/${O}/position`)).json()).online === true);
  OO = await loadedOrder(OT);
  await post(tel(OT), dTel({ state: "enroute", cmd_id: OO.cmd }));
  await new Promise((res) => setTimeout(res, 1200));
  await post(tel(OT), dTel({ state: "arrived", cmd_id: OO.cmd }));
  // under the 10 s retry: the forward to the order does not wait on D1
  check("the trip moves the order while D1 fails", await until(async () =>
    (await (await get(`/v1/orders/${OO.id}`)).json()).status === "delivered", 8000));
  await new Promise((res) => setTimeout(res, 7000));
} finally {
  const off = (await d1("SELECT name FROM sqlite_master WHERE type = 'table'")).map((r) => r.name);
  for (const t of OFF) if (off.includes(`${t}_off`)) await d1(`ALTER TABLE ${t}_off RENAME TO ${t}`);
}
check("rows arrive after D1 recovers", await until(async () =>
  (await d1(`SELECT count(*) AS n FROM samples WHERE drone_id = '${O}'`))[0].n === 2, 40000));
check("the outage trip's order and command steps arrive after D1 recovers", OO !== null && await until(async () => {
  const e = await d1(`SELECT status FROM order_events WHERE order_id = '${OO.id}' AND source = 'trip' ORDER BY seq`);
  const c = await d1(`SELECT status FROM command_events WHERE command_id = '${OO.cmd}' ORDER BY seq`);
  return e.map((x) => x.status).join() === "in_flight,delivered" && c.map((x) => x.status).join() === "queued,in_progress,done";
}, 40000));

// Task 6: messages and every command step reach D1
const M = `msg-${Date.now() % 1e6}`, t0 = Date.now();
await post(tel(M), sample(0, { armed: false, messages: [{ ts: t0, sev: 4, text: "one" }, { ts: t0 + 1, sev: 2, text: "two" }] }));
check("messages reach D1", await until(async () =>
  (await d1(`SELECT count(*) AS n FROM messages WHERE drone_id = '${M}' AND severity IN (2, 4)`))[0].n === 2));
await post(tel(M), sample(0, { armed: false })); // the wait above outlasts the 5 s online window
let r = await fetch(`${BASE}/v1/drones/${M}/commands`, { method: "POST", headers: CMD, body: JSON.stringify({ action: "hold" }) });
const C = (await r.json()).command.id;
r = await post(tel(M), sample(1, { armed: false }));
check("the laptop picks the command up", (await r.json()).command?.id === C);
await post(tel(M), sample(2, { armed: false, acks: [{ id: C, status: "accepted", reason: null }] }));
check("command steps reach D1 in order", await until(async () => {
  const e = await d1(`SELECT status FROM command_events WHERE command_id = '${C}' ORDER BY seq`);
  return e.map((x) => x.status).join() === "queued,delivered,accepted";
}));

// A newer command replaces one the laptop has not picked up yet
const SU = `supersede-${Date.now() % 1e6}`;
await post(tel(SU), sample(0, { armed: false }));
const hold = async () => (await (await fetch(`${BASE}/v1/drones/${SU}/commands`, { method: "POST", headers: CMD,
  body: JSON.stringify({ action: "hold" }) })).json()).command.id;
const C1 = await hold(), C2 = await hold();
check("a replaced command is queued then superseded, the new one queued", await until(async () => {
  const one = await d1(`SELECT status FROM command_events WHERE command_id = '${C1}' ORDER BY seq`);
  const two = await d1(`SELECT status FROM command_events WHERE command_id = '${C2}' ORDER BY seq`);
  return one.map((x) => x.status).join() === "queued,superseded" && two[0]?.status === "queued";
}));

// Task 7: orders and their steps reach D1
r = await post("/v1/orders", { items: [item], pickup: "qfc", dropoff: "uplace" }, RD);
const A = (await r.json()).id;
await patch(`/v1/orders/${A}`, { status: "cancelled", reason: "changed mind" });
check("order and its steps reach D1", await until(async () => {
  const o = await d1(`SELECT status, reason, deleted_at FROM orders WHERE id = '${A}'`);
  const e = await d1(`SELECT status, source FROM order_events WHERE order_id = '${A}' ORDER BY seq`);
  return o[0]?.status === "cancelled" && o[0].reason === "changed mind" && o[0].deleted_at === null
    && e.map((x) => `${x.status}/${x.source}`).join() === "placed/api,cancelled/api";
}));
// created, cancelled and deleted before the first copy
r = await post("/v1/orders", { items: [item], pickup: "qfc", dropoff: "uplace" }, RD);
const B = (await r.json()).id;
await patch(`/v1/orders/${B}`, { status: "cancelled" });
await del(`/v1/orders/${B}`);
check("a deleted order stays in history", await until(async () => {
  const o = await d1(`SELECT status, deleted_at FROM orders WHERE id = '${B}'`);
  const n = (await d1(`SELECT count(*) AS n FROM order_events WHERE order_id = '${B}'`))[0].n;
  return o[0]?.status === "cancelled" && o[0].deleted_at !== null && n === 3;
}));

// Task 8: the trip moves the order with no reader
const T = `trip-${Date.now() % 1e6}`;
const { id: TO, cmd: DC } = await loadedOrder(T);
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

if (fails) { console.log(`${fails} FAILED`); process.exit(1); }
console.log("ALL PASS");
