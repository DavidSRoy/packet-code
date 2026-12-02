import { test } from "node:test";
import assert from "node:assert/strict";
import { changeList, laneSegments } from "../src/lib/flight-timeline.ts";
import { findGaps } from "../src/lib/gaps.ts";

// flt_1 in test/seed.sql.
const SAMPLES = [
	{ ts: 10000, link: 1, mode: "GUIDED", trip_state: "uploading" },
	{ ts: 11000, link: 1, mode: "GUIDED", trip_state: "enroute" },
	{ ts: 12000, link: 0, mode: null, trip_state: null },
	{ ts: 13000, link: 0, mode: null, trip_state: null },
	{ ts: 20000, link: 1, mode: "LAND", trip_state: "landing" },
];

test("a lane runs each value to the next change, with missing values as no data, and the last run to the end", () => {
	assert.deepEqual(
		laneSegments(SAMPLES.map((s) => ({ ts: s.ts, value: s.mode })), 90000),
		[
			{ value: "GUIDED", from: 10000, to: 12000 },
			{ value: null, from: 12000, to: 20000 },
			{ value: "LAND", from: 20000, to: 90000 },
		],
	);
	assert.deepEqual(laneSegments([], 90000), []);
	assert.deepEqual(laneSegments([{ ts: 5, value: "A" }], 3), [{ value: "A", from: 5, to: 5 }]);
});

test("the change list has every change with its time, in time order", () => {
	const messages = [
		{ ts: 10500, severity: 6, text: "Fence enabled" },
		{ ts: 15000, severity: 2, text: "GPS glitch." },
	];
	assert.deepEqual(changeList({ samples: SAMPLES, gaps: findGaps(SAMPLES), messages, endedAt: 90000 }), [
		{ ts: 10000, text: "Mode GUIDED. Trip: Uploading route." },
		{ ts: 10500, text: "Message: Fence enabled." },
		{ ts: 11000, text: "Trip: En route." },
		{ ts: 12000, text: "Radio gap starts. Lasts 1 s." },
		{ ts: 13000, text: "Internet gap starts. Lasts 7 s." },
		{ ts: 15000, text: "Message: GPS glitch." },
		{ ts: 20000, text: "Mode LAND. Trip: Landing." },
		{ ts: 90000, text: "Flight ends." },
	]);
});

test("an open flight has no end in its change list, and a mode change alone names only the mode", () => {
	const samples = [
		{ ts: 1, link: 1, mode: "STABILIZE", trip_state: null },
		{ ts: 2, link: 1, mode: "GUIDED", trip_state: null },
	];
	assert.deepEqual(changeList({ samples, gaps: [], messages: [], endedAt: null }), [
		{ ts: 1, text: "Mode STABILIZE." },
		{ ts: 2, text: "Mode GUIDED." },
	]);
});
