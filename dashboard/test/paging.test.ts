import { test } from "node:test";
import assert from "node:assert/strict";
import { pageOf } from "../src/server/queries/paging.ts";
import { listFlights } from "../src/server/queries/flights.ts";
import { openDbWith } from "./sqlite-db.ts";

const ts = (row: { ts: number }): number => row.ts;
const rowsAt = (...times: number[]): { ts: number }[] => times.map((t) => ({ ts: t }));

test("a page drops the rows that share the next row's time and the cursor starts at that group", () => {
	// PAGE 3, four fetched rows: 50 and 40, then 30 ties with the fourth row.
	assert.deepEqual(pageOf(rowsAt(50, 40, 30, 30), 3, ts), { rows: rowsAt(50, 40), nextBefore: 31 });
	assert.deepEqual(pageOf(rowsAt(50, 30, 30, 30), 3, ts), { rows: rowsAt(50), nextBefore: 31 });
});

test("without a tie the page is whole and the cursor is one past the next row", () => {
	assert.deepEqual(pageOf(rowsAt(50, 40, 30, 20), 3, ts), { rows: rowsAt(50, 40, 30), nextBefore: 21 });
});

test("exactly PAGE rows, or fewer, is the last page", () => {
	assert.deepEqual(pageOf(rowsAt(50, 40, 30), 3, ts), { rows: rowsAt(50, 40, 30), nextBefore: null });
	assert.deepEqual(pageOf(rowsAt(), 3, ts), { rows: [], nextBefore: null });
});

test("a page whose rows all share the next row's time is kept whole", () => {
	assert.deepEqual(pageOf(rowsAt(30, 30, 30, 30), 3, ts), { rows: rowsAt(30, 30, 30), nextBefore: 30 });
});

test("listFlights walks two pages over a tie without skipping or repeating a flight", async () => {
	// 50 per page: 48 flights at distinct times, then three at the same time across the boundary.
	const values: string[] = [];
	for (let i = 0; i < 48; i++) values.push(`('flt_a${i}', 'alpha', ${100000 - i * 10})`);
	for (let i = 0; i < 3; i++) values.push(`('flt_t${i}', 'alpha', 5000)`);
	values.push("('flt_z', 'alpha', 1000)");
	const db = openDbWith(
		`INSERT INTO drones VALUES ('alpha', 1);
INSERT INTO flights (id, drone_id, started_at) VALUES ${values.join(", ")};`,
	);
	const first = await listFlights(db, { droneId: null, from: null, to: null, before: null });
	assert.equal(first.rows.length, 48);
	assert.equal(first.nextBefore, 5001);
	const second = await listFlights(db, { droneId: null, from: null, to: null, before: first.nextBefore });
	assert.deepEqual(second.rows.map((r) => r.id).sort(), ["flt_t0", "flt_t1", "flt_t2", "flt_z"]);
	assert.equal(second.nextBefore, null);
	const ids = [...first.rows, ...second.rows].map((r) => r.id);
	assert.equal(new Set(ids).size, 52);
});
