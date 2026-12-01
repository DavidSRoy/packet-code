import { test } from "node:test";
import assert from "node:assert/strict";
import { formatDistance, formatDuration, formatPercentUsed } from "../src/lib/format.ts";

test("formatting never shows NaN", () => {
	assert.deepEqual([formatDuration(45), formatDuration(75), formatDuration(3725), formatDuration(null)], ["45 s", "1 min 15 s", "1 h 2 min", "—"]);
	assert.deepEqual([formatDistance(342.9), formatDistance(1520), formatDistance(0), formatDistance(null)], ["343 m", "1.5 km", "0 m", "—"]);
	assert.deepEqual([formatPercentUsed(95, 93), formatPercentUsed(null, 93)], ["2%", "—"]);
});

test("formatDuration rounds first and drops zero parts", () => {
	assert.deepEqual(
		[formatDuration(0), formatDuration(44.6), formatDuration(59.6), formatDuration(60), formatDuration(3599.4), formatDuration(3600), formatDuration(7260), formatDuration(7290)],
		["0 s", "45 s", "1 min", "1 min", "59 min 59 s", "1 h", "2 h 1 min", "2 h 1 min"],
	);
});

test("formatDistance switches to km at 1000 m", () => {
	assert.deepEqual([formatDistance(999.4), formatDistance(1000), formatDistance(12345)], ["999 m", "1.0 km", "12.3 km"]);
});

test("formatPercentUsed clamps a negative result to 0%", () => {
	assert.deepEqual([formatPercentUsed(80, 79), formatPercentUsed(50, 90), formatPercentUsed(90, 90), formatPercentUsed(90, null)], ["1%", "0%", "0%", "—"]);
});

test("non-finite input gives an em dash", () => {
	assert.deepEqual(
		[formatDuration(NaN), formatDuration(Infinity), formatDistance(NaN), formatDistance(-Infinity), formatPercentUsed(NaN, 1), formatPercentUsed(1, Infinity)],
		["—", "—", "—", "—", "—", "—"],
	);
});
