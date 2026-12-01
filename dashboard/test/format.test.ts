import { test } from "node:test";
import assert from "node:assert/strict";
import {
	formatClockUtc,
	formatCount,
	formatDateUtc,
	formatDecimal,
	formatDistance,
	formatDistanceParts,
	formatDuration,
	formatLiveAge,
	formatPercentUsed,
	formatSinceStart,
} from "../src/lib/format.ts";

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

test("UTC clock and date come from UTC fields, whatever the machine's zone", () => {
	assert.deepEqual(
		[formatClockUtc(0), formatClockUtc(300000), formatClockUtc(90000), formatClockUtc(Date.UTC(2026, 10, 30, 23, 4, 9))],
		["00:00:00", "00:05:00", "00:01:30", "23:04:09"],
	);
	assert.deepEqual([formatDateUtc(10000), formatDateUtc(Date.UTC(2026, 10, 30, 23, 59))], ["1 Jan 1970", "30 Nov 2026"]);
});

test("time since the flight started reads m:ss, and h:mm:ss past an hour", () => {
	assert.deepEqual(
		[
			formatSinceStart(10000, 10000),
			formatSinceStart(20000, 10000),
			formatSinceStart(90000, 10000),
			formatSinceStart(10999, 10000),
			formatSinceStart(3_615_000, 10000),
			formatSinceStart(5000, 10000),
		],
		["0:00", "0:10", "1:20", "0:00", "1:00:05", "0:00"],
	);
});

test("counts use the singular for one", () => {
	assert.deepEqual(
		[formatCount(0, "drone", "drones"), formatCount(1, "drone", "drones"), formatCount(2, "message", "messages")],
		["0 drones", "1 drone", "2 messages"],
	);
});

test("decimals drop trailing zeros", () => {
	assert.deepEqual([formatDecimal(5, 1), formatDecimal(4.64, 1), formatDecimal(342.9, 1), formatDecimal(-0.04, 1)], ["5", "4.6", "342.9", "0"]);
});

test("live age reads in seconds while online and in minutes once offline", () => {
	assert.deepEqual(
		[formatLiveAge(0.7, true), formatLiveAge(12.4, true), formatLiveAge(360, false), formatLiveAge(40, false), formatLiveAge(61, false)],
		["Updated 0.7 s ago", "Updated 12 s ago", "Last update 6 min ago", "Last update 40 s ago", "Last update 1 min ago"],
	);
});

test("offline age counts in seconds, minutes, hours, then days", () => {
	assert.deepEqual(
		[59, 59.6, 60, 59 * 60, 60 * 60, 47 * 3600, 48 * 3600, 1440 * 60 * 3].map((s) => formatLiveAge(s, false)),
		[
			"Last update 59 s ago",
			"Last update 59 s ago",
			"Last update 1 min ago",
			"Last update 59 min ago",
			"Last update 1 h ago",
			"Last update 47 h ago",
			"Last update 2 days ago",
			"Last update 3 days ago",
		],
	);
});

test("distance parts split the number from its unit", () => {
	assert.deepEqual(
		[formatDistanceParts(342.9), formatDistanceParts(1520), formatDistanceParts(null)],
		[{ value: "343", unit: "m" }, { value: "1.5", unit: "km" }, null],
	);
});
