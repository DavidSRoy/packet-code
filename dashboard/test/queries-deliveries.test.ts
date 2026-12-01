import { test } from "node:test";
import assert from "node:assert/strict";
import {
	commandSteps,
	deliveryEvents,
	deliveryFlight,
	getDelivery,
	listDeliveries,
	parseItems,
	parsePlan,
} from "../src/server/queries/deliveries.ts";
import { openDbWith, openEmptyDb, openSeededDb } from "./sqlite-db.ts";

const db = openSeededDb();
const empty = openEmptyDb();

test("deliveries newest first, deleted ones included and marked", async () => {
	const { rows } = await listDeliveries(db, { status: null, before: null });
	assert.deepEqual(rows.map((r) => [r.id, r.deleted_at]), [["ord_2", 402000], ["ord_1", null]]);
	assert.deepEqual((await listDeliveries(db, { status: "delivered", before: null })).rows.map((r) => r.id), ["ord_1"]);
	assert.deepEqual((await listDeliveries(db, { status: null, before: 400000 })).rows.map((r) => r.id), ["ord_1"]);
});

test("a delivery with its plan, its flight and its command", async () => {
	const d = await getDelivery(db, "ord_1");
	assert.deepEqual([d?.items[0].qty, d?.plan?.length_m, d?.plan?.est_time_s], [2, 500, 120]);
	assert.deepEqual(d?.plan?.route_path, [[1.0, 2.0], [1.0002, 2.0]]);
	assert.equal((await deliveryFlight(db, "cmd_1"))?.id, "flt_1");
	assert.deepEqual((await commandSteps(db, "cmd_1")).map((s) => s.status), ["queued", "in_progress", "done"]);
	assert.equal((await getDelivery(db, "ord_2"))?.plan, null);
	assert.equal(await getDelivery(db, "nope"), null);
});

test("an empty database gives empty results, not errors", async () => {
	assert.deepEqual(await listDeliveries(empty, { status: null, before: null }), { rows: [], nextBefore: null });
	assert.deepEqual(await deliveryEvents(empty, "ord_1"), []);
	assert.equal(await deliveryFlight(empty, "cmd_1"), null);
});

test("items and plan that do not match give an empty list and null, malformed text included", () => {
	assert.deepEqual(parseItems("not json"), []);
	assert.deepEqual(parseItems('{"name":"Bowl"}'), []);
	assert.deepEqual(parseItems('[{"name":"Bowl","qty":"2"}]'), []);
	assert.deepEqual(parseItems('[{"name":"Bowl","qty":2}]'), [{ name: "Bowl", qty: 2 }]);
	assert.equal(parsePlan("not json"), null);
	assert.equal(parsePlan(null), null);
	assert.equal(parsePlan("[1]"), null);
	assert.deepEqual(parsePlan('{"length_m":"far"}'), { route_path: null, length_m: null, est_time_s: null });
	assert.deepEqual(parsePlan('{"route_path":[[1,2],"x"],"length_m":5}'), { route_path: null, length_m: 5, est_time_s: null });
});

test("the last step's time ignores a repeated status and a deletion, which move updated_at", async () => {
	assert.equal((await listDeliveries(db, { status: "delivered", before: null })).rows[0].last_step_at, 90000);
	// As the telemetry Worker copies a deletion: the event repeats the status, and its time becomes updated_at and deleted_at.
	const deleted = openDbWith(`INSERT INTO orders VALUES ('ord_7', 'cancelled', '[]', 'a', 'b', NULL, NULL, NULL, NULL, 1000, 402000, 402000);
INSERT INTO order_events (order_id, seq, ts, status, source) VALUES ('ord_7', 1, 1000, 'placed', 'api'), ('ord_7', 2, 401000, 'cancelled', 'api'),
 ('ord_7', 3, 402000, 'cancelled', 'api');`);
	const row = (await listDeliveries(deleted, { status: null, before: null })).rows[0];
	assert.deepEqual([row.last_step_at, row.updated_at], [401000, 402000]);
});

test("an order that is not delivered, failed or cancelled has no last step time", async () => {
	const open = openDbWith(`INSERT INTO orders VALUES ('ord_9', 'accepted', '[]', 'a', 'b', 'alpha', NULL, NULL, NULL, 1000, 3000, NULL);
INSERT INTO order_events (order_id, seq, ts, status, source) VALUES ('ord_9', 1, 1000, 'placed', 'api'), ('ord_9', 2, 2000, 'accepted', 'api');`);
	assert.equal((await listDeliveries(open, { status: null, before: null })).rows[0].last_step_at, null);
});

test("a status that recurs after another counts from the start of its last run", async () => {
	const looped = openDbWith(`INSERT INTO orders VALUES ('ord_8', 'failed', '[]', 'a', 'b', NULL, NULL, 'x', NULL, 1000, 9000, NULL);
INSERT INTO order_events (order_id, seq, ts, status, source) VALUES ('ord_8', 1, 1000, 'placed', 'api'), ('ord_8', 2, 2000, 'failed', 'api'),
 ('ord_8', 3, 3000, 'placed', 'api'), ('ord_8', 4, 4000, 'failed', 'api'), ('ord_8', 5, 9000, 'failed', 'dispatch');`);
	assert.equal((await listDeliveries(looped, { status: null, before: null })).rows[0].last_step_at, 4000);
});
