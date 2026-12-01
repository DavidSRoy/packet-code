import { test } from "node:test";
import assert from "node:assert/strict";
import { ORDER_NEXT, orderStatusForCommand, tripMove } from "../../src/orders-rules.ts";

test("tripMove", () => {
  assert.equal(tripMove("loaded", "in_progress"), "in_flight");
  assert.equal(tripMove("in_flight", "holding"), null);
  assert.equal(tripMove("in_flight", "done"), "delivered");
  assert.equal(tripMove("loaded", "done"), null);
  assert.equal(tripMove("loaded", "rejected"), "failed");
  assert.equal(tripMove("in_flight", "stopped_by_pilot"), "failed");
  assert.equal(tripMove("delivered", "failed"), null);
  assert.equal(tripMove("loaded", "queued"), null);
});

test("orderStatusForCommand maps trip statuses and ignores the rest", () => {
  assert.equal(orderStatusForCommand("returning"), "in_flight");
  assert.equal(orderStatusForCommand("expired"), "failed");
  assert.equal(orderStatusForCommand("accepted"), null);
  assert.deepEqual(ORDER_NEXT.delivered, []);
});
