import { test } from "node:test";
import assert from "node:assert/strict";
import { copyPending, nextAlarmDelay, type HistoryStatement } from "../../src/history/sink.ts";

const stmt = (n: number): HistoryStatement => ({ sql: "INSERT", params: [n] });
function source(rows: number[]) {
  let left = [...rows];
  return { read: (limit: number) => left.slice(0, limit), done: (b: number[]) => { left = left.slice(b.length); }, left: () => left };
}
test("copies in batches until nothing is left", async () => {
  const src = source(Array.from({ length: 450 }, (_, i) => i));
  const writes: number[] = [];
  const sink = { write: async (s: HistoryStatement[]) => { writes.push(s.length); } };
  let total = 0, n = 0;
  while ((n = await copyPending(() => src.read(200), (r) => r.map(stmt), sink, src.done)) > 0) total += n;
  assert.deepEqual(writes, [200, 200, 50]);
  assert.equal(total, 450);
  assert.equal(src.left().length, 0);
});
test("a failed write keeps the rows and rethrows", async () => {
  const src = source([1, 2, 3]);
  const sink = { write: async () => { throw new Error("D1 down"); } };
  await assert.rejects(copyPending(() => src.read(200), (r) => r.map(stmt), sink, src.done), /D1 down/);
  assert.equal(src.left().length, 3);
});
test("nothing pending writes nothing", async () => {
  let wrote = false;
  assert.equal(await copyPending(() => [], () => [], { write: async () => { wrote = true; } }, () => {}), 0);
  assert.equal(wrote, false);
});

const calm = { failed: false, forwardFailed: false, unforwarded: false, pending: false, openFlight: false };
test("nextAlarmDelay: retry after a failure, at once when pending, flush interval while flying, else none", () => {
  assert.equal(nextAlarmDelay({ ...calm, failed: true, pending: true, openFlight: true }), 10000);
  assert.equal(nextAlarmDelay({ ...calm, pending: true }), 0);
  assert.equal(nextAlarmDelay({ ...calm, openFlight: true }), 5000);
  assert.equal(nextAlarmDelay(calm), null);
});
test("nextAlarmDelay: unforwarded steps go at once when the forward worked, whatever D1 did", () => {
  assert.equal(nextAlarmDelay({ ...calm, failed: true, unforwarded: true, openFlight: true }), 0);
  assert.equal(nextAlarmDelay({ ...calm, unforwarded: true }), 0);
});
test("nextAlarmDelay: a failed forward waits for the retry, so it cannot loop", () => {
  assert.equal(nextAlarmDelay({ ...calm, failed: true, forwardFailed: true, unforwarded: true }), 10000);
  assert.equal(nextAlarmDelay({ ...calm, failed: true, forwardFailed: true, unforwarded: true, pending: true }), 10000);
});
