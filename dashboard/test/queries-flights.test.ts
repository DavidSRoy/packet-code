import { test } from "node:test";
import assert from "node:assert/strict";
import { getDrone, listDrones } from "../src/server/queries/drones.ts";
import {
	type FlightFilter,
	SQL,
	flightMessages,
	flightSamples,
	getFlight,
	latestFlightOf,
	listFlights,
} from "../src/server/queries/flights.ts";
import { openEmptyDb, openSeededDb, plan } from "./sqlite-db.ts";

const db = openSeededDb();
const empty = openEmptyDb();
const NONE: FlightFilter = { droneId: null, from: null, to: null, before: null };

test("drones with their open and last flight", async () => {
	assert.deepEqual(await listDrones(db), [
		{ id: "alpha", first_seen_at: 1000, open_flight_id: "flt_3", open_flight_started_at: 300000, last_flight_at: 300000 },
		{ id: "bravo", first_seen_at: 2000, open_flight_id: null, open_flight_started_at: null, last_flight_at: 200000 },
	]);
	assert.equal(await getDrone(db, "nope"), null);
	assert.deepEqual(await getDrone(db, "bravo"), {
		id: "bravo",
		first_seen_at: 2000,
		open_flight_id: null,
		open_flight_started_at: null,
		last_flight_at: 200000,
	});
});

test("an empty database gives empty results, not errors", async () => {
	assert.deepEqual(await listDrones(empty), []);
	assert.deepEqual(await listFlights(empty, NONE), { rows: [], nextBefore: null });
	assert.equal(await latestFlightOf(empty, "alpha"), null);
});

test("flights newest first, with the delivery they carried", async () => {
	const { rows, nextBefore } = await listFlights(db, NONE);
	assert.deepEqual(rows.map((r) => [r.id, r.order_id]), [["flt_3", null], ["flt_2", null], ["flt_1", "ord_1"]]);
	assert.equal(nextBefore, null);
	assert.deepEqual((await listFlights(db, { ...NONE, droneId: "bravo" })).rows.map((r) => r.id), ["flt_2"]);
	assert.deepEqual((await listFlights(db, { ...NONE, from: 100000, to: 250000 })).rows.map((r) => r.id), ["flt_2"]);
	assert.deepEqual((await listFlights(db, { ...NONE, before: 200000 })).rows.map((r) => r.id), ["flt_1"]);
});

test("an open flight has null summary fields", async () => {
	const f = await getFlight(db, "flt_3");
	assert.deepEqual([f?.ended_at, f?.end_observed, f?.duration_s, f?.distance_m], [null, null, null, null]);
	assert.equal((await latestFlightOf(db, "alpha"))?.id, "flt_3");
});

test("samples and messages of a flight", async () => {
	const s = await flightSamples(db, "flt_1");
	assert.deepEqual([s.rows.length, s.isTruncated, s.rows[2].link, s.rows[2].lat], [5, false, 0, null]);
	assert.deepEqual((await flightMessages(db, "alpha", 10000, 90000)).map((m) => m.text), ["Fence enabled", "GPS glitch"]);
});

test("the two large tables are read through an index", () => {
	assert.match(plan(SQL.flightSamples), /INDEX samples_flight/);
	assert.match(plan(SQL.flightMessages), /USING PRIMARY KEY/);
});
