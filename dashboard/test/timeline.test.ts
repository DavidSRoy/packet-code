import { test } from "node:test";
import assert from "node:assert/strict";
import { collapseSteps, segments } from "../src/lib/timeline.ts";
import { deliveryEvents } from "../src/server/queries/deliveries.ts";
import { openSeededDb } from "./sqlite-db.ts";

const db = openSeededDb();

test("repeated statuses collapse to one step each", async () => {
	const steps = collapseSteps(await deliveryEvents(db, "ord_1"));
	assert.deepEqual(steps.map((s) => s.status), ["placed", "accepted", "picked_up", "loaded", "in_flight", "delivered"]);
	assert.deepEqual(steps.map((s) => s.sincePreviousMs), [null, 1000, 1000, 1000, 3000, 79000]);
	assert.deepEqual([steps[1].source, steps[4].source], ["api", "trip"]);
	assert.deepEqual(collapseSteps([]), []);
});

test("a deleted order's repeated cancelled collapses to its first", async () => {
	const steps = collapseSteps(await deliveryEvents(db, "ord_2"));
	assert.deepEqual(steps.map((s) => [s.status, s.ts]), [["placed", 400000], ["cancelled", 401000]]);
});

test("a status that returns later is a new step", () => {
	const steps = collapseSteps([
		{ seq: 1, ts: 1, status: "a", source: "api", reason: null },
		{ seq: 2, ts: 2, status: "b", source: "api", reason: null },
		{ seq: 3, ts: 3, status: "a", source: "api", reason: null },
	]);
	assert.deepEqual(steps.map((s) => s.status), ["a", "b", "a"]);
});

test("segments run until the next different value, skipping nulls", () => {
	assert.deepEqual(
		segments([{ ts: 1, value: "GUIDED" }, { ts: 2, value: "GUIDED" }, { ts: 3, value: null }, { ts: 4, value: "LAND" }]),
		[{ value: "GUIDED", from: 1, to: 4 }, { value: "LAND", from: 4, to: 4 }],
	);
	assert.deepEqual(segments([]), []);
	assert.deepEqual(segments([{ ts: 1, value: null }]), []);
});

test("a null between equal values does not split the run", () => {
	assert.deepEqual(
		segments([{ ts: 1, value: "A" }, { ts: 2, value: null }, { ts: 3, value: "A" }, { ts: 5, value: "B" }]),
		[{ value: "A", from: 1, to: 5 }, { value: "B", from: 5, to: 5 }],
	);
});
