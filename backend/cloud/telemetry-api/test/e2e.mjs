// End-to-end test against a running `wrangler dev` (default http://127.0.0.1:8787).
// Uses the tokens from .dev.vars. Run: npm run dev  (in one terminal), then: npm test
const BASE = process.env.API ?? "http://127.0.0.1:8787";
const ING = { Authorization: "Bearer dev-ingest-token", "Content-Type": "application/json" };
const RD = { Authorization: "Bearer dev-read-token" };
const T0 = Date.now() - 5000;
const ID = `test-${Date.now() % 100000}`;
let fails = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); if (!ok) fails++; };
const get = (p, h = RD) => fetch(BASE + p, { headers: h });
const post = (p, body, h = ING) => fetch(BASE + p, { method: "POST", headers: h, body: JSON.stringify(body) });
const sample = (i) => ({ ts: Date.now(), link: true, lat: 37.7749 + i * 1e-5, lon: -122.4194, alt_msl: 30, height: 1.0 + i,
  vn: 0.5, ve: 0, vd: -0.1, hdg: 317, roll: 0.5, pitch: -0.2, mode: "GUIDED", armed: true, batt_v: 24.6, batt_a: 18.2,
  batt_pct: 72, batt_mah: 1820, batt_min: 8.4, gps_fix: 3, sats: 18, home_lat: 37.7749, home_lon: -122.4194,
  yaw: 181.5, batt_cap: 6500, batt_min_basis: "flight", rc_ok: true, rssi: 200, sd_stop: false, sa_on: true,
  fence_on: true, fence_r: 50, camera_live: false,
  lat_fc: 37.7752, lon_fc: -122.4194, gps_q: "bad", gps_why: ["6 sats", "jump filtered"], gps_hdop: 2.5, gps_hacc: 12.3, pos_filtered: true,
  box_camera: { source: "radio", age_s: 0.3, box: { id: 1, tags: null, ntags: 2, px_per_cell: 28.6,
    drone_m: [0.21, -0.01, 0.27], camera_m: [null, null, 0.24], yaw_deg: 179.8, tilt_deg: 3.5 } },
  messages: [{ ts: T0 + i, sev: 4, text: `msg ${i}` }] });

let r = await get("/v1/health", {});
check("health", r.ok);

r = await get(`/v1/drones/${ID}/position`, {});
check("read without token -> 401", r.status === 401);
r = await post(`/v1/drones/${ID}/telemetry`, sample(0), { ...ING, Authorization: "Bearer dev-read-token" });
check("ingest with read token -> 401", r.status === 401);
r = await post(`/v1/drones/${ID}/telemetry`, { ts: Date.now(), lat: 200, lon: 0 });
check("lat out of range -> 400", r.status === 400);
r = await post(`/v1/drones/${ID}/telemetry`, { lat: 1, lon: 1 });
check("missing ts -> 400", r.status === 400);
r = await get(`/v1/drones/BAD_ID/position`);
check("bad drone id -> 400", r.status === 400);

r = await get(`/v1/drones/${ID}/position`);
let j = await r.json();
check("no data yet -> offline, null position", r.ok && j.online === false && j.position === null);

// WebSocket stream: open it, then ingest, and wait for the update
const ws = new WebSocket(`${BASE.replace("http", "ws")}/v1/drones/${ID}/stream?token=dev-read-token`);
const got = [];
ws.onmessage = (e) => got.push(JSON.parse(e.data));
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

for (let i = 0; i < 3; i++) {
  r = await post(`/v1/drones/${ID}/telemetry`, sample(i));
  check(`ingest ${i}`, r.ok);
}
await new Promise((res) => setTimeout(res, 300));

r = await get(`/v1/drones/${ID}/position`);
j = await r.json();
check("position online", j.online === true, JSON.stringify(j.position));
check("position matches last sample", Math.abs(j.position.lat - (37.7749 + 2e-5)) < 1e-9 && j.position.height_m === 3);
check("velocity", j.velocity.ground_speed_ms === 0.5 && j.heading_deg === 317);

r = await get(`/v1/drones/${ID}/state`);
j = await r.json();
check("state fields", j.mode === "GUIDED" && j.armed === true && j.battery.cell_v === 4.1 && j.gps.satellites === 18);
check("battery percent, used, time left", j.battery.percent === 72 && j.battery.used_mah === 1820 && j.battery.time_left_min === 8.4);

check("new state fields", j.attitude.yaw_deg === 181.5 && j.battery.capacity_mah === 6500
  && j.pilot_radio.rssi === 200 && j.pilot_radio.backend_switch_on === true && j.fence.radius_m === 50
  && j.box_camera.source === "radio" && j.box_camera.box.drone_m[2] === 0.27);
check("gps quality fields", j.gps.quality === "bad" && j.gps.accuracy_m === 12.3 && j.gps.position_filtered === true
  && j.gps.fc_position.lat === 37.7752 && j.gps.reasons.length === 2);
check("camera block is best effort, not live", j.camera.best_effort === true && j.camera.live === false);
check("state has recent messages", j.messages.length === 3 && j.messages.at(-1).text === "msg 2");

r = await get(`/v1/drones/${ID}/messages?since=0`);
j = await r.json();
check("messages endpoint", j.count === 3 && j.messages[0].severity === 4);

// H.264 frame record: 4 B length, 1 B flags (1 = key), 8 B time ms (float64), Annex B data
const rec = (key, payload) => {
  const b = new Uint8Array(13 + payload.length), dv = new DataView(b.buffer);
  dv.setUint32(0, payload.length); dv.setUint8(4, key ? 1 : 0); dv.setFloat64(5, Date.now()); b.set(payload, 13);
  return b;
};
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const KEY = new Uint8Array([0, 0, 0, 1, 0x67, 0x42, 0, 0x1f, 0, 0, 0, 1, 0x68, 1, 0, 0, 0, 1, 0x65, 9]);   // SPS, PPS, IDR
const P1 = new Uint8Array([0, 0, 0, 1, 0x41, 7]), P2 = new Uint8Array([0, 0, 0, 1, 0x41, 8]);
const CAM = { ...ING, "Content-Type": "application/x-packet-h264" };
r = await get(`/v1/drones/${ID}/camera.h264`);
check("no video -> 503", r.status === 503);
const camWs = new WebSocket(`${BASE.replace("http", "ws")}/v1/drones/${ID}/camera/stream?token=dev-read-token`);
camWs.binaryType = "arraybuffer";
const frames = [];
camWs.onmessage = (e) => frames.push(new Uint8Array(e.data));
await new Promise((res, rej) => { camWs.onopen = res; camWs.onerror = rej; });
r = await fetch(`${BASE}/v1/drones/${ID}/camera`, { method: "POST", headers: CAM, body: rec(false, P2) });
check("camera post of a delta frame before any keyframe", r.ok);
r = await fetch(`${BASE}/v1/drones/${ID}/camera`, { method: "POST", headers: CAM, body: cat(rec(true, KEY), rec(false, P1)) });
check("camera post key + delta", r.ok && (await r.json()).frames === 2);
r = await fetch(`${BASE}/v1/drones/${ID}/camera`, { method: "POST", headers: CAM, body: "nope" });
check("camera post not records -> 400", r.status === 400);
r = await fetch(`${BASE}/v1/drones/${ID}/camera`, { method: "POST", headers: CAM, body: rec(true, KEY).slice(0, 20) });
check("camera post cut record -> 400", r.status === 400);
r = await get(`/v1/drones/${ID}/camera.h264`);
let b = new Uint8Array(await r.arrayBuffer());
check("camera.h264 is Annex B from the keyframe", r.ok && b.length === KEY.length + P1.length && b[4] === 0x67
  && r.headers.get("X-Frames") === "2" && r.headers.get("Content-Type") === "video/h264");
r = await fetch(`${BASE}/v1/drones/${ID}/camera.h264?token=dev-read-token`);
check("camera.h264 with ?token", r.ok);
await new Promise((res) => setTimeout(res, 300));
check("camera stream starts at the keyframe", frames.length === 2 && (frames[0][4] & 1) === 1 && frames[0][13 + 4] === 0x67
  && frames[1].length === 13 + P1.length, `(${frames.length} msgs)`);
const late = new WebSocket(`${BASE.replace("http", "ws")}/v1/drones/${ID}/camera/stream?token=dev-read-token`);
late.binaryType = "arraybuffer";
const lateFrames = [];
late.onmessage = (e) => lateFrames.push(new Uint8Array(e.data));
await new Promise((res, rej) => { late.onopen = res; late.onerror = rej; });
await fetch(`${BASE}/v1/drones/${ID}/camera`, { method: "POST", headers: CAM, body: rec(false, P2) });
await new Promise((res) => setTimeout(res, 300));
check("a late viewer gets the GOP from the keyframe, then new frames", lateFrames.length === 3 && (lateFrames[0][4] & 1) === 1,
  `(${lateFrames.length} msgs)`);
late.close();
camWs.close();
r = await get(`/v1/drones/${ID}/state`);
j = await r.json();
check("camera live after a frame", j.camera.live === true);

r = await get(`/v1/drones/${ID}/track?limit=2`);
j = await r.json();
check("track limit=2 gives newest 2, oldest first", j.count === 2 && j.points[0].height_m === 2 && j.points[1].height_m === 3);

check("stream got initial + 3 updates", got.length >= 4 && got.at(-1).data.position.height_m === 3, `(${got.length} msgs)`);
check("state stream gets no camera frames", got.every(m => m.type === "state"));
ws.close();

const bad = new WebSocket(`${BASE.replace("http", "ws")}/v1/drones/${ID}/stream?token=wrong`);
const opened = await new Promise((res) => { bad.onopen = () => res(true); bad.onerror = () => res(false); });
check("stream bad token is refused", opened === false);

const patch = (p, body, h = RD) => fetch(BASE + p, { method: "PATCH", headers: { ...h, "Content-Type": "application/json" }, body: JSON.stringify(body) });
const del = (p, h = RD) => fetch(BASE + p, { method: "DELETE", headers: h });
const item = { name: "Bowl", qty: 2 };

r = await post(`/v1/orders`, { items: [item], pickup: "qfc", dropoff: "uplace" }, {});
check("orders create without token -> 401", r.status === 401);
r = await patch(`/v1/orders/ord_nope`, { status: "accepted" }, {});
check("orders patch without token -> 401", r.status === 401);
r = await post(`/v1/orders`, { items: [], pickup: "qfc", dropoff: "uplace" }, RD);
check("orders create empty items -> 400", r.status === 400);
r = await post(`/v1/orders`, { items: [item], pickup: "QFC!", dropoff: "uplace" }, RD);
check("orders create bad pickup -> 400", r.status === 400);
r = await post(`/v1/orders`, { items: [{ name: "Bowl", qty: 0 }], pickup: "qfc", dropoff: "uplace" }, RD);
check("orders create bad qty -> 400", r.status === 400);

r = await post(`/v1/orders`, { items: [item], pickup: "qfc", dropoff: "uplace" }, RD);
j = await r.json();
check("orders create -> 201 placed", r.status === 201 && j.status === "placed" && j.id.startsWith("ord_")
  && j.drone_id === null && j.command_id === null, j.id);
const OID = j.id;

r = await get(`/v1/orders/${OID}`);
j = await r.json();
check("orders get one", r.ok && j.id === OID && j.items[0].qty === 2);
r = await get(`/v1/orders/ord_nope`);
check("orders get unknown -> 404", r.status === 404);

r = await patch(`/v1/orders/${OID}`, { status: "delivered" });
check("orders illegal jump placed -> delivered -> 400", r.status === 400);
r = await patch(`/v1/orders/${OID}`, { status: "shipped" });
check("orders bad status -> 400", r.status === 400);
r = await patch(`/v1/orders/${OID}`, { status: "accepted", drone_id: "BAD_ID" });
check("orders bad drone_id -> 400", r.status === 400);

r = await patch(`/v1/orders/${OID}`, { status: "accepted", drone_id: "packet-v0" });
j = await r.json();
check("orders accept + assign", r.ok && j.status === "accepted" && j.drone_id === "packet-v0");
for (const s of ["picked_up", "loaded", "in_flight", "delivered"]) {
  r = await patch(`/v1/orders/${OID}`, { status: s });
  check(`orders -> ${s}`, r.ok && (await r.json()).status === s);
}
r = await patch(`/v1/orders/${OID}`, { status: "cancelled" });
check("orders terminal is immutable -> 400", r.status === 400);
r = await del(`/v1/orders/${OID}`);
check("orders delete terminal -> ok", r.ok);
r = await get(`/v1/orders/${OID}`);
check("orders get after delete -> 404", r.status === 404);

r = await post(`/v1/orders`, { items: [item], pickup: "qfc", dropoff: "uplace" }, RD);
const LIVE = (await r.json()).id;
r = await del(`/v1/orders/${LIVE}`);
check("orders delete live -> 400", r.status === 400);
r = await patch(`/v1/orders/${LIVE}`, { status: "cancelled", reason: "customer changed mind" });
j = await r.json();
check("orders cancel with reason", r.ok && j.status === "cancelled" && j.reason === "customer changed mind");
r = await get(`/v1/orders?status=placed`);
j = await r.json();
check("orders list filters by status", r.ok && Array.isArray(j.orders) && j.orders.every(o => o.status === "placed"));
r = await del(`/v1/orders/${LIVE}`);
check("orders delete cancelled -> ok", r.ok);

// ---- dispatch: accept files the plan, loaded releases the goto, reads mirror the trip ----
const D1 = "dispatch-1";
const dTel = (mission) => ({ ts: Date.now(), link: true, lat: 47.6625, lon: -122.2950, batt_pct: 80,
  autonomy: { sa_on: true, pad: "qfc",
    pads: { qfc: { name: "QFC", lat: 47.6625, lon: -122.2950 }, uplace: { name: "UPLACE", lat: 47.664, lon: -122.299 } },
    can_goto: ["uplace"], mission: { state: "idle", ...(mission ?? {}) } } });
r = await post(`/v1/drones/${D1}/telemetry`, dTel());
check("dispatch drone online", r.ok);
r = await fetch(`${BASE}/v1/drones/${D1}/routes`, { method: "POST", headers: ING, body: JSON.stringify({
  pads: { qfc: { name: "QFC", lat: 47.6625, lon: -122.2950 } },
  routes: [{ from: "qfc", to: "uplace", approved: true,
             path: [[47.6625, -122.2950], [47.664, -122.299]], length_m: 500, est_time_s: 120 }] }) });
check("dispatch routes uploaded", r.ok);

r = await post(`/v1/orders`, { items: [item], pickup: "qfc", dropoff: "uplace" }, RD);
const DORD = (await r.json()).id;
r = await patch(`/v1/orders/${DORD}`, { status: "accepted", drone_id: D1 });
j = await r.json();
check("dispatch accept files plan, no command yet",
  r.ok && j.status === "accepted" && j.flight_plan?.to === "uplace" && j.command_id === null && j.reason === null, DORD);

r = await patch(`/v1/orders/${DORD}`, { status: "picked_up" });
check("dispatch -> picked_up", r.ok);
r = await patch(`/v1/orders/${DORD}`, { status: "loaded" });
j = await r.json();
check("dispatch loaded releases goto", r.ok && typeof j.command_id === "string" && j.command_id.startsWith("cmd_"));
const DCMD = j.command_id;
r = await get(`/v1/drones/${D1}/commands`);
j = await r.json();
check("dispatch goto queued for drone", j.commands.some(c => c.id === DCMD && c.action === "goto" && c.pad === "uplace"));

r = await post(`/v1/drones/${D1}/telemetry`, dTel({ state: "enroute", cmd_id: DCMD }));
const orderIs = async (status) => {
  const end = Date.now() + 5000;
  while (Date.now() < end) {
    if ((await (await get(`/v1/orders/${DORD}`)).json()).status === status) return true;
    await new Promise((res) => setTimeout(res, 200));
  }
  return false;
};
check("dispatch trip moves the order to in_flight", await orderIs("in_flight"));
r = await post(`/v1/drones/${D1}/telemetry`, dTel({ state: "arrived", cmd_id: DCMD }));
check("dispatch trip moves the order to delivered", await orderIs("delivered"));

r = await post(`/v1/orders`, { items: [item], pickup: "qfc", dropoff: "nowhere" }, RD);
const NOROUTE = (await r.json()).id;
r = await patch(`/v1/orders/${NOROUTE}`, { status: "accepted", drone_id: D1 });
j = await r.json();
check("dispatch no route stays accepted with reason",
  r.ok && j.status === "accepted" && j.command_id === null && j.flight_plan === null && /no approved route/.test(j.reason ?? ""));
r = await post(`/v1/orders`, { items: [item], pickup: "qfc", dropoff: "uplace" }, RD);
const OFF = (await r.json()).id;
r = await patch(`/v1/orders/${OFF}`, { status: "accepted", drone_id: "ghost-9" });
j = await r.json();
check("dispatch offline drone stays accepted with reason",
  r.ok && j.command_id === null && /offline/.test(j.reason ?? ""));
r = await post(`/v1/orders`, { items: [item], pickup: "qfc", dropoff: "uplace" }, RD);
const NODRONE = (await r.json()).id;
r = await patch(`/v1/orders/${NODRONE}`, { status: "accepted" });
check("dispatch accept without drone -> 400", r.status === 400);

console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);
