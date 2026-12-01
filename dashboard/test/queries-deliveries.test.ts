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
import { openEmptyDb, openSeededDb } from "./sqlite-db.ts";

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
