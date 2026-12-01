import { test } from "node:test";
import assert from "node:assert/strict";
import { flightStatement, staleFlight, stepFlight, summarizeFlight } from "../../src/history/flights.ts";
import { SAMPLE_COLUMNS } from "../../src/history/sample.ts";

const id = () => "flt_new";
const none = { stale: null, opened: null, closed: null };
const open = { id: "flt_a", lastLinkAt: 1000 };

function row(ts, over) {
  const r = Object.fromEntries(SAMPLE_COLUMNS.map((c) => [c.name, null]));
  return { ...r, ts, link: 1, ...over };
}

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
test("summary of a flight", () => {
  const f = summarizeFlight("flt_a", [
    row(1000, { lat: 47, lon: -122, height_m: 0, vn_ms: 0, ve_ms: 0, batt_pct: 80, batt_mah: 100, batt_v: 24.0, gps_quality: "good" }),
    row(2000, { lat: 47.00001, lon: -122, height_m: 5, vn_ms: 3, ve_ms: 4, batt_pct: 79, batt_mah: 110, batt_v: 23.1, gps_quality: "poor", trip_state: "enroute", trip_command_id: "cmd_9" }),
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
test("a trip id counts only while the trip is active, so an old delivery's id is skipped", () => {
  const f = summarizeFlight("flt_c", [
    row(1000, { trip_state: "arrived", trip_command_id: "cmd_old" }),
    row(2000, { trip_state: "arrived", trip_command_id: "cmd_old" }),
    row(3000, { trip_state: "enroute", trip_command_id: "cmd_new" }),
  ], 3000, true);
  assert.equal(f.command_id, "cmd_new");
});
test("a flight where every row with an id is arrived or idle has no command", () => {
  const f = summarizeFlight("flt_d", [
    row(1000, { trip_state: "arrived", trip_command_id: "cmd_old" }),
    row(2000, { trip_state: "idle", trip_command_id: "cmd_old", flyto_state: "idle", flyto_command_id: "cmd_fly_old" }),
  ], 2000, true);
  assert.equal(f.command_id, null);
});
test("a fly-to flight takes the fly-to id over an old trip id", () => {
  const f = summarizeFlight("flt_e", [
    row(1000, { trip_state: "arrived", trip_command_id: "cmd_old", flyto_state: "enroute", flyto_command_id: "cmd_fly" }),
  ], 1000, true);
  assert.equal(f.command_id, "cmd_fly");
});
test("gps_worst_quality is bad when a bad row is present", () => {
  const f = summarizeFlight("flt_f", [
    row(1000, { gps_quality: "good" }), row(2000, { gps_quality: "bad" }), row(3000, { gps_quality: "poor" }),
  ], 3000, true);
  assert.equal(f.gps_worst_quality, "bad");
});
test("a 200,000-row flight summarizes without exceeding the argument limit", () => {
  const rows = Array.from({ length: 200_000 }, (_, i) =>
    row(i, { height_m: i % 1000, batt_v: 25 - (i % 5000) / 1000, vn_ms: i % 7, ve_ms: 0 }));
  const f = summarizeFlight("flt_g", rows, 200_000, true);
  assert.equal(f.max_height_m, 999);
  assert.equal(f.min_batt_v, 25 - 4999 / 1000);
  assert.equal(f.max_ground_speed_ms, 6);
});
test("the flight statement replaces by id", () => {
  const s = flightStatement("d1", summarizeFlight("flt_b", [row(1000, {})], 1000, true));
  assert.match(s.sql, /^INSERT OR REPLACE INTO flights \(id, drone_id,/);
  assert.equal(s.params.length, 20);
});
