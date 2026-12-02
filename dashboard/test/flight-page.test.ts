import { test } from "node:test";
import assert from "node:assert/strict";
import { FLIGHT_ID, flightTrack } from "../src/server/flight-page.ts";
import { flightPanels } from "../src/server/flight-panels.ts";
import { flightSamples, getFlight } from "../src/server/queries/flights.ts";
import { openDbWith, openSeededDb } from "./sqlite-db.ts";

test("a flight id has the shape the telemetry Worker gives it", () => {
	assert.deepEqual(
		["flt_1", "flt_mf3k2x1a9c4e2b", "flt_nope"].map((id) => FLIGHT_ID.test(id)),
		[true, true, true],
	);
	assert.deepEqual(
		["NOT_AN_ID", "flt_", "flt_A", "flt_1/2", "alpha", `flt_${"a".repeat(64)}`].map((id) => FLIGHT_ID.test(id)),
		[false, false, false, false, false, false],
	);
});

test("one read of the samples gives the path, the timeline, the charts and the gaps, each with only its fields", async () => {
	const { rows } = await flightSamples(openSeededDb(), "flt_1");
	const track = flightTrack(rows);
	assert.deepEqual(track.path[1], { ts: 11000, lat: 1.0001, lon: 2.0 });
	assert.deepEqual(track.path[2], { ts: 12000, lat: null, lon: null });
	assert.deepEqual(track.timeline[0], { ts: 10000, mode: "GUIDED", trip_state: "uploading" });
	assert.deepEqual(Object.keys(track.charts[0]).sort(), [
		"batt_pct",
		"gps_hacc_m",
		"height_m",
		"radio_air_db",
		"radio_air_noise_dbm",
		"radio_gnd_db",
		"radio_gnd_noise_dbm",
		"ts",
		"ve_ms",
		"vn_ms",
	]);
	assert.deepEqual(track.gaps, [
		{ kind: "radio", from: 12000, to: 13000 },
		{ kind: "internet", from: 13000, to: 20000 },
	]);
});

test("the flight page's panels: the samples once, the linked delivery with its route, the messages of the flight", async () => {
	const db = openSeededDb();
	const flt1 = await getFlight(db, "flt_1");
	assert.ok(flt1 !== null);
	const panels = flightPanels(db, flt1);
	const samples = await panels.samples;
	assert.equal(samples.status, "ready");
	if (samples.status === "ready") assert.deepEqual([samples.data.track.path.length, samples.data.isTruncated], [5, false]);
	const delivery = await panels.delivery;
	assert.deepEqual(delivery.status === "ready" ? [delivery.data?.id, delivery.data?.plan?.route_path] : null, ["ord_1", [[1.0, 2.0], [1.0002, 2.0]]]);
	const messages = await panels.messages;
	assert.deepEqual(messages.status === "ready" ? messages.data.map((m) => m.text) : null, ["Fence enabled", "GPS glitch"]);
});

test("an open flight has no delivery and its messages run to now", async () => {
	const db = openDbWith(`INSERT INTO drones VALUES ('alpha', 1);
INSERT INTO flights (id, drone_id, started_at) VALUES ('flt_open', 'alpha', 1000);
INSERT INTO messages VALUES ('alpha', 2000, 'Before now', 6), ('alpha', 9000, 'After now', 6);`);
	const flight = await getFlight(db, "flt_open");
	assert.ok(flight !== null);
	const panels = flightPanels(db, flight, () => 5000);
	assert.deepEqual(await panels.delivery, { status: "ready", data: null });
	const messages = await panels.messages;
	assert.deepEqual(messages.status === "ready" ? messages.data.map((m) => m.text) : null, ["Before now"]);
});

test("no samples gives empty slices", () => {
	assert.deepEqual(flightTrack([]), { path: [], timeline: [], charts: [], gaps: [] });
});
