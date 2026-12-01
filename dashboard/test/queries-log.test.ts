import { test } from "node:test";
import assert from "node:assert/strict";
import { listLog, type LogFilter } from "../src/server/queries/log.ts";
import { openEmptyDb, openSeededDb } from "./sqlite-db.ts";

const db = openSeededDb();
const empty = openEmptyDb();
const NONE: LogFilter = { droneId: null, maxSeverity: null, from: null, to: null, before: null };

test("messages and command steps merged, newest first", async () => {
	const { rows } = await listLog(db, NONE);
	assert.deepEqual(rows.map((r) => [r.kind, r.ts]), [["message", 210000], ["command", 90000], ["message", 15000], ["command", 11000], ["message", 10500], ["command", 8001]]);
	assert.deepEqual([rows[1].status, rows[1].command_id], ["done", "cmd_1"]);
});

test("filters", async () => {
	assert.deepEqual((await listLog(db, { ...NONE, droneId: "bravo" })).rows.map((r) => r.text), ["Low battery"]);
	assert.deepEqual((await listLog(db, { ...NONE, maxSeverity: 4 })).rows.map((r) => r.text), ["Low battery", "GPS glitch"]);
	assert.deepEqual((await listLog(db, { ...NONE, from: 9000, to: 12000 })).rows.map((r) => r.ts), [11000, 10500]);
	assert.deepEqual((await listLog(db, { ...NONE, before: 11000 })).rows.map((r) => r.ts), [10500, 8001]);
});

test("an empty database gives an empty log, not an error", async () => {
	assert.deepEqual(await listLog(empty, NONE), { rows: [], nextBefore: null });
});
