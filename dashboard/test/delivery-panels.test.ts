import { test } from "node:test";
import assert from "node:assert/strict";
import { deliveryPanels } from "../src/server/delivery-panels.ts";
import { getDelivery } from "../src/server/queries/deliveries.ts";
import { openSeededDb } from "./sqlite-db.ts";

const db = openSeededDb();

async function panelsOf(id: string) {
	const delivery = await getDelivery(db, id);
	if (delivery === null) throw new Error(`[delivery-panels.test:panelsOf] No such delivery — {"id":"${id}"}`);
	return deliveryPanels(db, delivery);
}

test("a delivered order reads its steps, flight, flown path and command steps", async () => {
	const panels = await panelsOf("ord_1");
	const [events, flight, path, commands] = await Promise.all([panels.events, panels.flight, panels.path, panels.commands]);
	assert.equal(events.status === "ready" && events.data.length, 9);
	assert.equal(flight.status === "ready" && flight.data?.id, "flt_1");
	assert.deepEqual(path.status === "ready" && path.data.map((p) => p.ts), [10000, 11000, 12000, 13000, 20000]);
	assert.deepEqual(path.status === "ready" && path.data[2], { ts: 12000, lat: null, lon: null });
	assert.equal(commands.status === "ready" && commands.data.length, 3);
});

test("an order with no command has no flight, no path and no command steps, and none of it is an error", async () => {
	const panels = await panelsOf("ord_2");
	assert.deepEqual(await panels.flight, { status: "ready", data: null });
	assert.deepEqual(await panels.path, { status: "ready", data: [] });
	assert.deepEqual(await panels.commands, { status: "ready", data: [] });
});

test("a failed flight read fails the path too, and the other panels still read", async () => {
	const delivery = await getDelivery(db, "ord_1");
	if (delivery === null) throw new Error("[delivery-panels.test] ord_1 is not seeded — {}");
	const failing = {
		prepare: (sql: string) =>
			sql.includes("FROM flights f")
				? { bind: () => ({ all: () => Promise.reject(new Error("down")) }) }
				: db.prepare(sql),
	};
	const originalError = console.error;
	console.error = () => {};
	try {
		const panels = deliveryPanels(failing, delivery);
		assert.deepEqual(await panels.flight, { status: "error" });
		assert.deepEqual(await panels.path, { status: "error" });
		assert.equal((await panels.events).status, "ready");
		assert.equal((await panels.commands).status, "ready");
	} finally {
		console.error = originalError;
	}
});
