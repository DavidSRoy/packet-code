import { test } from "node:test";
import assert from "node:assert/strict";
import { cursorParam, listHref, searchParam, utcDayStart } from "../src/lib/list-filters.ts";
import { flightCells, flightListParams } from "../src/server/flight-list.ts";
import { listFlights } from "../src/server/queries/flights.ts";
import { openSeededDb } from "./sqlite-db.ts";

const DAY = 86_400_000;

test("a search param is its first non-empty value", () => {
	assert.deepEqual(
		[searchParam(undefined), searchParam(""), searchParam("  "), searchParam("a"), searchParam(["b", "c"]), searchParam([])],
		[null, null, null, "a", "b", null],
	);
});

test("a UTC date reads as the start of that day, and an impossible one is ignored", () => {
	assert.equal(utcDayStart("1970-01-02"), DAY);
	assert.equal(utcDayStart("2026-12-01"), Date.UTC(2026, 11, 1));
	assert.deepEqual(
		[utcDayStart(null), utcDayStart("2026-02-31"), utcDayStart("2026-13-01"), utcDayStart("1 Dec 2026"), utcDayStart("2026-12-1")],
		[null, null, null, null, null],
	);
});

test("a cursor is a whole number of ms, else ignored", () => {
	assert.deepEqual([cursorParam("5001"), cursorParam("0"), cursorParam("-1"), cursorParam("1.5"), cursorParam("x"), cursorParam(null)], [5001, 0, null, null, null, null]);
});

test("a list link keeps only the set values", () => {
	assert.equal(listHref("/flights", { drone: null, from: null }), "/flights");
	assert.equal(listHref("/flights", { drone: "mock-v0", from: null, before: "5001" }), "/flights?drone=mock-v0&before=5001");
	assert.equal(listHref("/flights", { drone: "a&b" }), "/flights?drone=a%26b");
});

test("flight list params: drone, From and To as UTC days with To included, and the cursor", () => {
	const read = flightListParams({ drone: "alpha", from: "1970-01-01", to: "1970-01-02", before: "300000" });
	assert.deepEqual(read.filter, { droneId: "alpha", from: 0, to: 2 * DAY, before: 300000 });
	assert.deepEqual(read.form, { drone: "alpha", from: "1970-01-01", to: "1970-01-02" });
	assert.equal(read.isFiltered, true);
});

test("flight list params ignore what they cannot read", () => {
	const read = flightListParams({ drone: "NOT AN ID", from: "yesterday", to: "", before: "soon" });
	assert.deepEqual(read.filter, { droneId: null, from: null, to: null, before: null });
	assert.deepEqual(read.form, { drone: null, from: null, to: null });
	assert.equal(read.isFiltered, false);
	assert.equal(flightListParams({ before: "5" }).isFiltered, false);
});

test("flight list cells: an open flight shows — for its summary values and In flight for its end", async () => {
	const { rows } = await listFlights(openSeededDb(), { droneId: null, from: null, to: null, before: null });
	assert.deepEqual(rows.map(flightCells), [
		{ start: "1 Jan 1970, 00:05:00 UTC", duration: "—", maxHeight: "—", distance: "—", batteryUsed: "—", end: "In flight" },
		{ start: "1 Jan 1970, 00:03:20 UTC", duration: "1 min", maxHeight: "3 m", distance: "0 m", batteryUsed: "1%", end: "Not observed" },
		{ start: "1 Jan 1970, 00:00:10 UTC", duration: "1 min 20 s", maxHeight: "10 m", distance: "343 m", batteryUsed: "2%", end: "Observed" },
	]);
});
