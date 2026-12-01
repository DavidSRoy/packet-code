import { test } from "node:test";
import assert from "node:assert/strict";
import { droneTrack } from "../src/server/drone-track.ts";
import { loadable } from "../src/server/loadable-query.ts";
import { openEmptyDb, openSeededDb } from "./sqlite-db.ts";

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
