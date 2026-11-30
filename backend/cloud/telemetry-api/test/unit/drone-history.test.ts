import { test } from "node:test";
import assert from "node:assert/strict";
import { armHistoryAlarm, lastCommandEventSeq, nextAlarmDelay, recordCommandEvent, recordSample, rememberDroneId }
  from "../../src/history/drone-history.ts";

test("nextAlarmDelay: retry after a failure, at once when pending, flush interval while flying, else none", () => {
  assert.equal(nextAlarmDelay(true, true, true), 10000);
  assert.equal(nextAlarmDelay(false, true, false), 0);
  assert.equal(nextAlarmDelay(false, false, true), 5000);
  assert.equal(nextAlarmDelay(false, false, false), null);
});

// Storage that fails every call, as a full disk or a missing table would.
const broken = { exec() { throw new Error("disk full"); } };
const brokenStorage = { sql: broken, getAlarm: async () => null, setAlarm: async () => { throw new Error("alarm refused"); } };

test("history work on the telemetry POST path logs a failure and does not throw", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  assert.doesNotThrow(() => rememberDroneId(broken, "d1"));
  assert.doesNotThrow(() => recordSample(broken, "d1", { ts: 1, link: true, armed: true }, 1000));
  assert.doesNotThrow(() => recordCommandEvent(broken, "cmd_1", 1000));
  assert.equal(lastCommandEventSeq(broken, "d1"), 0);
  await armHistoryAlarm(brokenStorage, "d1", true, 1000);
  await armHistoryAlarm(brokenStorage, "d1", false, 1000);
  const lines = log.mock.calls.map((c) => String(c.arguments[0]));
  assert.equal(lines.length, 6);
  const fns = ["rememberDroneId", "recordSample", "recordCommandEvent", "lastCommandEventSeq", "armHistoryAlarm", "armHistoryAlarm"];
  lines.forEach((line, i) => assert.match(line, new RegExp(`^\\[History:${fns[i]}\\] [a-z ]+ — \\{.*\\}$`)));
  assert.match(lines[0], /"drone":"d1".*disk full/);
  assert.match(lines[2], /"command":"cmd_1".*disk full/);
  assert.match(lines[4], /"drone":"d1".*alarm refused/);
});
