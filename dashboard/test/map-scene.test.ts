import { test } from "node:test";
import assert from "node:assert/strict";
import { mapScene } from "../src/lib/map-scene.ts";

// flt_1 in test/seed.sql: made-up coordinates, not a place.
const PATH = [
	{ ts: 10000, lat: 1.0, lon: 2.0 },
	{ ts: 11000, lat: 1.0001, lon: 2.0 },
	{ ts: 12000, lat: null, lon: null },
	{ ts: 13000, lat: null, lon: null },
	{ ts: 20000, lat: 1.0002, lon: 2.0 },
];

test("the flown path splits where positions are missing, with the gap labelled by its times", () => {
	const scene = mapScene(PATH, 10000, [
		[1.0, 2.0],
		[1.0002, 2.0],
	]);
	assert.deepEqual(scene.runs, [
		[
			[1.0, 2.0],
			[1.0001, 2.0],
		],
		[[1.0002, 2.0]],
	]);
	assert.deepEqual(scene.gaps, [{ from: [1.0001, 2.0], to: [1.0002, 2.0], label: "No position, 0:01 to 0:10" }]);
	assert.deepEqual(scene.start, { at: [1.0, 2.0], label: "Start 0:00" });
	assert.deepEqual(scene.last, { at: [1.0002, 2.0], label: "Last position 0:10" });
	assert.deepEqual(scene.route, [
		[1.0, 2.0],
		[1.0002, 2.0],
	]);
});

test("a long silence between two positions is a gap too", () => {
	const scene = mapScene(
		[
			{ ts: 0, lat: 1, lon: 2 },
			{ ts: 10000, lat: 1.0001, lon: 2 },
		],
		0,
		null,
	);
	assert.equal(scene.runs.length, 2);
	assert.equal(scene.gaps[0]?.label, "No position, 0:00 to 0:10");
});

test("one position has a start and no separate last position; no position has neither", () => {
	const one = mapScene([{ ts: 5000, lat: 1, lon: 2 }], 0, null);
	assert.deepEqual([one.start?.label, one.last], ["Start 0:05", null]);
	const none = mapScene([{ ts: 5000, lat: null, lon: null }], 0, [[1, 2]]);
	assert.deepEqual([none.runs, none.start, none.last, none.route], [[], null, null, null]);
});
