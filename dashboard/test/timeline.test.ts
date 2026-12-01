import { test } from "node:test";
import assert from "node:assert/strict";
import { collapseSteps } from "../src/lib/timeline.ts";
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
