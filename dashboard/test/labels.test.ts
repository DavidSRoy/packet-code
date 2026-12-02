import { test } from "node:test";
import assert from "node:assert/strict";
import { ORDER_STATUS_CODES, flightPhase, flytoStateLabel, gpsQualityLabel, orderStatusLabel, severityName, tripStateLabel } from "../src/lib/labels.ts";

test("trip states read as the approved words, unknown ones as sent", () => {
	assert.deepEqual(
		["idle", "starting", "uploading", "enroute", "landing", "arrived", "holding", "returning", "failed", "pilot", "warp"].map(tripStateLabel),
		["Idle", "Starting", "Uploading route", "En route", "Landing", "Arrived", "Holding", "Returning", "Failed", "Pilot in control", "warp"],
	);
});

test("a sent code that names an object member is shown as sent, never as that member", () => {
	for (const code of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
		assert.equal(tripStateLabel(code), code);
		assert.equal(orderStatusLabel(code), code);
		assert.equal(flytoStateLabel(code), code);
	}
});

test("order statuses read as the approved words", () => {
	assert.deepEqual(
		["placed", "accepted", "picked_up", "loaded", "in_flight", "delivered", "failed", "cancelled", "other"].map(orderStatusLabel),
		["Placed", "Accepted", "Picked up", "Loaded", "In flight", "Delivered", "Failed", "Cancelled", "other"],
	);
});

test("severity names cover 0 to 7", () => {
	assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(severityName), ["Emergency", "Alert", "Critical", "Error", "Warning", "Notice", "Info", "Debug"]);
	assert.equal(severityName(9), "Debug");
});

test("GPS quality is good, poor or bad, anything else is not a known quality", () => {
	assert.deepEqual(["good", "poor", "bad", "great"].map(gpsQualityLabel), ["Good", "Poor", "Bad", null]);
});

test("a flight is in flight, finished, or ended without being observed", () => {
	assert.equal(flightPhase({ ended_at: null, end_observed: null }), "in_flight");
	assert.equal(flightPhase({ ended_at: 90000, end_observed: 1 }), "finished");
	assert.equal(flightPhase({ ended_at: 260000, end_observed: 0 }), "end_not_observed");
});

test("the status choices of the delivery filter follow the approved table", () => {
	assert.deepEqual(ORDER_STATUS_CODES, ["placed", "accepted", "picked_up", "loaded", "in_flight", "delivered", "failed", "cancelled"]);
});
