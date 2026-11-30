import { test } from "node:test";
import assert from "node:assert/strict";
import { nextAlarmDelay } from "../../src/history/drone-history.ts";

test("nextAlarmDelay: retry after a failure, at once when pending, flush interval while flying, else none", () => {
  assert.equal(nextAlarmDelay(true, true, true), 10000);
  assert.equal(nextAlarmDelay(false, true, false), 0);
  assert.equal(nextAlarmDelay(false, false, true), 5000);
  assert.equal(nextAlarmDelay(false, false, false), null);
});
