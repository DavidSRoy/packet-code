import { test } from "node:test";
import assert from "node:assert/strict";
import { chartRuns, flightDomain, niceTicks, placeLabels, pointsExtent, seriesPoints, timeTicks, toPercent } from "../src/lib/chart.ts";

test("the line breaks at missing values", () => {
	assert.deepEqual(chartRuns([{ t: 1, v: 1 }, { t: 2, v: null }, { t: 3, v: 3 }, { t: 4, v: 4 }]), [[{ t: 1, v: 1 }], [{ t: 3, v: 3 }, { t: 4, v: 4 }]]);
	assert.deepEqual(chartRuns([{ t: 1, v: null }]), []);
	assert.deepEqual(chartRuns([]), []);
});

test("series points break the line across an internet gap even when both sides have values", () => {
	const samples = [
		{ ts: 1000, v: 1 },
		{ ts: 2000, v: 2 },
		{ ts: 9000, v: 3 },
	];
	assert.deepEqual(
		seriesPoints(samples, (s) => s.v),
		[
			{ t: 1000, v: 1 },
			{ t: 2000, v: 2 },
			{ t: 2000, v: null },
			{ t: 9000, v: 3 },
		],
	);
	assert.deepEqual(chartRuns(seriesPoints(samples, (s) => s.v)).length, 2);
});

test("a flight's panels span its start to its end, or to the last sample while open", () => {
	assert.deepEqual(flightDomain(10000, 90000, [{ ts: 10000 }, { ts: 20000 }]), { from: 10000, to: 90000 });
	assert.deepEqual(flightDomain(300000, null, [{ ts: 300000 }, { ts: 305000 }]), { from: 300000, to: 305000 });
	assert.deepEqual(flightDomain(300000, null, []), { from: 300000, to: 300000 });
	assert.deepEqual([toPercent(20000, { from: 10000, to: 90000 }), toPercent(5, { from: 10, to: 10 }), toPercent(99, { from: 0, to: 10 })], [12.5, 0, 100]);
});

test("the extent of several series skips missing values and holds for very long series", () => {
	assert.deepEqual(
		pointsExtent([
			[{ t: 1, v: 3 }, { t: 2, v: null }],
			[{ t: 1, v: -2 }, { t: 2, v: 7 }],
		]),
		{ min: -2, max: 7 },
	);
	assert.equal(pointsExtent([[{ t: 1, v: null }], []]), null);
	const long = Array.from({ length: 500_000 }, (_, i) => ({ t: i, v: i % 100 }));
	assert.deepEqual(pointsExtent([long]), { min: 0, max: 99 });
});

test("end labels keep apart and stay inside the plot, pushing up from the bottom", () => {
	assert.deepEqual(placeLabels([20, 25], 10, 5), [20, 30]);
	assert.deepEqual(placeLabels([98, 96], 10, 5), [85, 95]);
	assert.deepEqual(placeLabels([50], 10, 5), [50]);
	assert.deepEqual(placeLabels([0], 10, 5), [5]);
	assert.deepEqual(placeLabels([], 10, 5), []);
});

test("y ticks are round numbers that cover the values", () => {
	assert.deepEqual(niceTicks(0, 5), [0, 2, 4, 6]);
	assert.deepEqual(niceTicks(0, 10), [0, 5, 10]);
	assert.deepEqual(niceTicks(90, 100), [90, 95, 100]);
	assert.deepEqual(niceTicks(-108, -82), [-110, -100, -90, -80]);
	assert.deepEqual(niceTicks(3, 3), [2, 3, 4]);
	assert.deepEqual(niceTicks(0, 0), [0, 1]);
});

test("time ticks step at a round interval and mark every other one minor", () => {
	assert.deepEqual(
		timeTicks(80000).map((t) => [t.ms, t.isMinor]),
		[[0, false], [10000, true], [20000, false], [30000, true], [40000, false], [50000, true], [60000, false], [70000, true], [80000, false]],
	);
	assert.deepEqual(timeTicks(0).map((t) => t.ms), [0]);
	assert.ok(timeTicks(3600000).length <= 9);
	assert.deepEqual(timeTicks(25000).map((t) => t.ms), [0, 5000, 10000, 15000, 20000, 25000]);
});
