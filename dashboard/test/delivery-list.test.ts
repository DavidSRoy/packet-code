import { test } from "node:test";
import assert from "node:assert/strict";
import { deliveryCells, deliveryListParams } from "../src/server/delivery-list.ts";
import type { DeliveryListRow } from "../src/server/queries/deliveries.ts";

function row(over: Partial<DeliveryListRow>): DeliveryListRow {
	return {
		id: "ord_1",
		status: "delivered",
		items: [{ name: "Bowl", qty: 2 }],
		pickup: "qfc",
		dropoff: "uplace",
		drone_id: "alpha",
		command_id: null,
		reason: null,
		plan: null,
		created_at: 5000,
		updated_at: 90000,
		deleted_at: null,
		last_step_at: 90000,
		...over,
	};
}

test("delivery list params: a known status and the cursor", () => {
	const read = deliveryListParams({ status: "delivered", before: "5001" });
	assert.deepEqual(read.filter, { status: "delivered", before: 5001 });
	assert.deepEqual(read.form, { status: "delivered" });
	assert.equal(read.isFiltered, true);
});

test("an unknown status, one that names an object member, and a blank one are ignored; the cursor alone is no filter", () => {
	for (const status of ["bogus", "constructor", "__proto__", "", "DELIVERED"]) {
		const read = deliveryListParams({ status });
		assert.deepEqual(read.filter, { status: null, before: null });
		assert.deepEqual(read.form, { status: null });
		assert.equal(read.isFiltered, false);
	}
	const paged = deliveryListParams({ before: "400000" });
	assert.equal(paged.isFiltered, false);
	assert.equal(paged.filter.before, 400000);
	assert.equal(deliveryListParams({ status: ["failed", "placed"] }).filter.status, "failed");
});

test("list cells: created time, items, route and total time", () => {
	const cells = deliveryCells(row({ items: [{ name: "Bowl", qty: 2 }, { name: "Wrap", qty: 1 }], created_at: 0, last_step_at: 65000 }));
	assert.deepEqual(cells, { created: "1 Jan 1970, 00:00:00 UTC", items: "2 × Bowl, 1 × Wrap", route: "qfc → uplace", totalTime: "1 min 5 s" });
});

test("total time is shown for delivered, failed and cancelled orders only, and a missing step time is a dash", () => {
	const totals = ["placed", "accepted", "picked_up", "loaded", "in_flight", "delivered", "failed", "cancelled"].map(
		(status) => deliveryCells(row({ status, created_at: 1000, last_step_at: 13000 })).totalTime,
	);
	assert.deepEqual(totals, ["—", "—", "—", "—", "—", "12 s", "12 s", "12 s"]);
	assert.equal(deliveryCells(row({ last_step_at: null })).totalTime, "—");
	assert.equal(deliveryCells(row({ created_at: 5000, last_step_at: 1000 })).totalTime, "0 s");
});

test("an order with no readable items has a dash in Items", () => {
	assert.equal(deliveryCells(row({ items: [] })).items, "—");
});
