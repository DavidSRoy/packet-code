import { test } from "node:test";
import assert from "node:assert/strict";
import { DELIVERY_ID, deliveryMeta, planFlightFacts, stepRows } from "../src/server/delivery-page.ts";
import type { Delivery, OrderEvent } from "../src/server/queries/deliveries.ts";
import type { FlightRow } from "../src/server/queries/flights.ts";

function delivery(over: Partial<Delivery>): Delivery {
	return {
		id: "ord_1",
		status: "delivered",
		items: [{ name: "Bowl", qty: 2 }],
		pickup: "qfc",
		dropoff: "uplace",
		drone_id: "alpha",
		command_id: "cmd_1",
		reason: null,
		plan: { route_path: null, length_m: 500, est_time_s: 120 },
		created_at: 0,
		updated_at: 0,
		deleted_at: null,
		...over,
	};
}

function flight(over: Partial<FlightRow>): FlightRow {
	const base: FlightRow = {
		id: "flt_1", drone_id: "alpha", started_at: 0, ended_at: 80000, end_observed: 1, duration_s: 80, sample_count: 81,
		max_height_m: 10, max_ground_speed_ms: null, distance_m: 342.9, batt_pct_start: 95, batt_pct_end: 93, mah_used: 40,
		min_batt_v: null, gps_worst_quality: null, command_id: "cmd_1", start_lat: null, start_lon: null, end_lat: null,
		end_lon: null, order_id: "ord_1",
	};
	return { ...base, ...over };
}

test("an order id as the telemetry Worker makes it passes; anything else is never queried", () => {
	assert.equal(DELIVERY_ID.test("ord_mlx3k9a1b2c3d"), true);
	for (const bad of ["ord_", "ORD_1", "ord_a/b", "ord_a b", "flt_1", `ord_${"a".repeat(41)}`, "ord_a-b", ""]) {
		assert.equal(DELIVERY_ID.test(bad), false, bad);
	}
});

test("steps: one row per step with the time and the time after the step before", () => {
	const events: OrderEvent[] = [
		{ seq: 1, ts: 5000, status: "placed", source: "api", reason: null },
		{ seq: 2, ts: 6000, status: "accepted", source: "api", reason: null },
		{ seq: 3, ts: 6001, status: "accepted", source: "dispatch", reason: null },
		{ seq: 4, ts: 71000, status: "delivered", source: "trip", reason: null },
	];
	assert.deepEqual(
		stepRows(events).map((r) => [r.step, r.time, r.after]),
		[["Placed", "00:00:05 UTC", "—"], ["Accepted", "00:00:06 UTC", "1 s"], ["Delivered", "00:01:11 UTC", "1 min 5 s"]],
	);
	assert.deepEqual(stepRows([]), []);
});

test("plan and flight facts: both, no plan, no flight, an open flight", () => {
	assert.deepEqual(planFlightFacts(delivery({}), flight({})), {
		plan: { length: "500 m", time: "2 min" },
		flight: { id: "flt_1", distance: "343 m", time: "1 min 20 s" },
	});
	assert.equal(planFlightFacts(delivery({ plan: null }), flight({})).plan, null);
	assert.equal(planFlightFacts(delivery({}), null).flight, null);
	assert.deepEqual(planFlightFacts(delivery({ plan: { route_path: null, length_m: null, est_time_s: null } }), null).plan, { length: "—", time: "—" });
	assert.deepEqual(planFlightFacts(delivery({}), flight({ ended_at: null, distance_m: null, duration_s: null })).flight, {
		id: "flt_1", distance: "—", time: "—",
	});
});

test("the meta line: items, route and the creation time", () => {
	const text = deliveryMeta(delivery({ items: [{ name: "Bowl", qty: 2 }, { name: "Wrap", qty: 1 }], created_at: 3_723_000 }));
	assert.equal(text, "2 × Bowl, 1 × Wrap · qfc → uplace · Created 01:02:03 UTC, 1 Jan 1970");
	assert.equal(deliveryMeta(delivery({ items: [], created_at: 0 })), "qfc → uplace · Created 00:00:00 UTC, 1 Jan 1970");
});
