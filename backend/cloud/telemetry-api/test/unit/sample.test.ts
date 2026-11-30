import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanRadio, sampleStatement, SAMPLE_COLUMNS, toSampleRow } from "../../src/history/sample.ts";

const T = {
  ts: 1000, link: true, lat: 1.5, lon: 2.5, lat_fc: 1.4, lon_fc: 2.4, alt_msl: 30, height: 12,
  vn: 3, ve: 0.5, vd: -0.2, hdg: 90, yaw: 91, roll: 1, pitch: 2,
  mode: "GUIDED", armed: true, batt_v: 15.2, batt_a: 8, batt_pct: 80, batt_mah: 500,
  gps_fix: 3, sats: 12, gps_q: "good", gps_hacc: 0.9, gps_hdop: 0.8, pos_filtered: false,
  rc_ok: true, rssi: 200, sd_stop: false, sa_on: true,
  autonomy: { sa_on: true, pad: null, pads: {}, can_goto: [],
    mission: { state: "enroute", from: "a", to: "b", item: 2, items: 5, reason: null, cmd_id: "cmd_1" } },
  flyto: { state: "idle", cmd_id: null },
  radio: { gnd_db: 27.4, gnd_noise: -89, air_db: 34.7, air_noise: -95, rxerrors: 271, age_s: 0.4 },
  box_camera: { source: "radio", age_s: 0.1, detection_hz: 5, camera: null, boxes: [],
    box: { id: 1, tags: null, ntags: 2, px_per_cell: null, drone_m: [0.21, -0.01, 0.27], camera_m: [],
      yaw_deg: 179.8, tilt_deg: 0, range_m: null, rvec: null, tvec: null, outlines: null } },
};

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
