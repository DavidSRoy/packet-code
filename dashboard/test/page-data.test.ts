import { test } from "node:test";
import assert from "node:assert/strict";
import { droneTrack } from "../src/server/drone-track.ts";
import { loadable } from "../src/server/loadable-query.ts";
import { openDbWith, openEmptyDb, openSeededDb } from "./sqlite-db.ts";

const db = openSeededDb();

test("a query's result becomes a ready value", async () => {
	assert.deepEqual(await loadable("Test:ok", {}, async () => [1, 2]), { status: "ready", data: [1, 2] });
});

test("a query that throws becomes an error value and is logged without its data", async (t) => {
	const logged: string[] = [];
	t.mock.method(console, "error", (line: string) => {
		logged.push(line);
	});
	const result = await loadable("DronePage:getDrone", { droneId: "alpha" }, async () => {
		throw new Error("D1_ERROR: no such table: drones");
	});
	assert.deepEqual(result, { status: "error" });
	assert.deepEqual(logged, ['[DronePage:getDrone] Query failed — {"droneId":"alpha","reason":"D1_ERROR: no such table: drones"}']);
});

test("the track of a drone is its open flight, else its last one", async () => {
	assert.deepEqual(await droneTrack(db, "alpha"), {
		flight: { id: "flt_3", startedAt: 300000, isOpen: true },
		map: { path: [], route: null },
	});
	assert.deepEqual(await droneTrack(db, "bravo"), {
		flight: { id: "flt_2", startedAt: 200000, isOpen: false },
		map: { path: [], route: null },
	});
});

test("a drone that has never flown has no flight and an empty path", async () => {
	assert.deepEqual(await droneTrack(openEmptyDb(), "charlie"), { flight: null, map: { path: [], route: null } });
});

test("the track of a closed flight carries its positions in time order, gaps kept", async () => {
	const db = openDbWith(`
INSERT INTO drones VALUES ('delta', 1000);
INSERT INTO flights (id, drone_id, started_at, ended_at, end_observed) VALUES ('flt_a', 'delta', 1000, 5000, 1),
  ('flt_b', 'delta', 10000, 14000, 1);
INSERT INTO samples (drone_id, ts, flight_id, link, lat, lon) VALUES ('delta', 1000, 'flt_a', 1, 9.0, 9.0),
  ('delta', 12000, 'flt_b', 1, 1.0001, 2.0), ('delta', 11000, 'flt_b', 1, 1.0, 2.0),
  ('delta', 13000, 'flt_b', 0, NULL, NULL);`);
	assert.deepEqual(await droneTrack(db, "delta"), {
		flight: { id: "flt_b", startedAt: 10000, isOpen: false },
		map: {
			path: [
				{ ts: 11000, lat: 1.0, lon: 2.0 },
				{ ts: 12000, lat: 1.0001, lon: 2.0 },
				{ ts: 13000, lat: null, lon: null },
			],
			route: null,
		},
	});
});
