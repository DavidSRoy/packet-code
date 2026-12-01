import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchLiveState } from "../src/server/live.ts";
import { liveAfterError, liveView, parseDroneState } from "../src/lib/live-state.ts";
import type { DroneState, LiveState } from "../src/lib/live-state.ts";

test("asks the telemetry Worker with the read token", async () => {
	const calls: [string, string][] = [];
	const t = {
		fetch: async (url: string, init: { headers: Record<string, string> }) => {
			calls.push([url, init.headers.Authorization]);
			return { status: 200, text: async () => '{"online":true}' };
		},
	};
	assert.deepEqual(await fetchLiveState(t, "tok", "packet-v0"), { status: 200, body: '{"online":true}' });
	assert.deepEqual(calls, [["https://telemetry/v1/drones/packet-v0/state", "Bearer tok"]]);
});

test("a bad id never reaches the telemetry Worker", async () => {
	let called = false;
	const t = {
		fetch: async () => {
			called = true;
			return { status: 200, text: async () => "" };
		},
	};
	const bad = await fetchLiveState(t, "tok", "../orders");
	assert.deepEqual(bad, { status: 400, body: '{"error":"bad drone id"}' });
	assert.equal(called, false);
});

test("an id of 33 characters is refused, 32 is accepted", async () => {
	const t = { fetch: async () => ({ status: 200, text: async () => "{}" }) };
	assert.equal((await fetchLiveState(t, "tok", "a".repeat(33))).status, 400);
	assert.equal((await fetchLiveState(t, "tok", "a".repeat(32))).status, 200);
});

test("an unreachable or refusing telemetry Worker gives 502", async () => {
	assert.equal((await fetchLiveState({ fetch: async () => { throw new Error("down"); } }, "tok", "packet-v0")).status, 502);
	assert.equal((await fetchLiveState({ fetch: async () => ({ status: 401, text: async () => "" }) }, "tok", "packet-v0")).status, 502);
});

test("a failure reveals neither the telemetry status, body, error nor token", async () => {
	const thrown = await fetchLiveState({ fetch: async () => { throw new Error("secret-tok boom"); } }, "secret-tok", "packet-v0");
	assert.deepEqual(thrown, { status: 502, body: '{"error":"live state unavailable"}' });
	const refused = await fetchLiveState({ fetch: async () => ({ status: 500, text: async () => "internal secret-tok" }) }, "secret-tok", "packet-v0");
	assert.deepEqual(refused, { status: 502, body: '{"error":"live state unavailable"}' });
});

const FULL = {
	drone_id: "mock-v0",
	online: true,
	age_s: 0.4,
	updated_at: "2026-11-30T10:00:00.000Z",
	position: { lat: 1.5, lon: 2.5, height_m: 12.5 },
	heading_deg: 90,
	home: { lat: 1.4, lon: 2.4 },
	mode: "GUIDED",
	armed: true,
	battery: { percent: 72, voltage_v: 24.6, current_a: 18.2, time_left_min: 8.4 },
	gps: { fix_type: 3, satellites: 18, quality: "good", accuracy_m: 1.2 },
	pilot_radio: { link_ok: true, rssi: 200, kill_switch_on: false, backend_switch_on: true },
	telemetry_radio: { gnd_db: 30, gnd_noise: -90, air_db: 28, air_noise: -91 },
	autonomy: { trip: { state: "enroute", from: "qfc", to: "uplace", progress: 60, reason: null } },
	flyto: { state: "idle" },
	messages: [{ time: "2026-11-30T09:59:59.000Z", severity: 6, text: "Fence enabled" }],
};

test("parseDroneState keeps every field of a full state", () => {
	assert.deepEqual(parseDroneState(JSON.stringify({ ...FULL, extra: "ignored" })), FULL);
});

test("parseDroneState turns every missing field into null", () => {
	assert.deepEqual(parseDroneState('{"drone_id":"x","online":false}'), {
		drone_id: "x",
		online: false,
		age_s: null,
		updated_at: null,
		position: null,
		heading_deg: null,
		home: null,
		mode: null,
		armed: null,
		battery: null,
		gps: null,
		pilot_radio: null,
		telemetry_radio: null,
		autonomy: null,
		flyto: null,
		messages: null,
	});
});

test("parseDroneState turns wrong types in optional fields into null", () => {
	const s = parseDroneState(
		JSON.stringify({
			drone_id: "x",
			online: true,
			age_s: "soon",
			mode: 5,
			armed: "yes",
			position: { lat: "1", lon: 2, height_m: null },
			battery: { percent: 50, voltage_v: "high" },
			messages: [{ time: "t", severity: 6, text: "ok" }, { time: 1, severity: 6, text: "bad" }, "junk"],
		}),
	);
	assert.ok(s);
	assert.equal(s.age_s, null);
	assert.equal(s.mode, null);
	assert.equal(s.armed, null);
	assert.deepEqual(s.position, { lat: null, lon: 2, height_m: null });
	assert.deepEqual(s.battery, { percent: 50, voltage_v: null, current_a: null, time_left_min: null });
	assert.deepEqual(s.messages, [{ time: "t", severity: 6, text: "ok" }]);
});

test("parseDroneState rejects text that is not a drone state", () => {
	assert.equal(parseDroneState("not json"), null);
	assert.equal(parseDroneState(""), null);
	assert.equal(parseDroneState("[1,2]"), null);
	assert.equal(parseDroneState("42"), null);
	assert.equal(parseDroneState("null"), null);
	assert.equal(parseDroneState('{"online":true}'), null);
	assert.equal(parseDroneState('{"drone_id":"x"}'), null);
	assert.equal(parseDroneState('{"drone_id":1,"online":true}'), null);
	assert.equal(parseDroneState('{"drone_id":"x","online":"true"}'), null);
});

function liveOf(online: boolean): DroneState {
	const state = parseDroneState(JSON.stringify({ drone_id: "mock-v0", online }));
	if (state === null) throw new Error("[live.test:liveOf] The test state did not parse — {}");
	return state;
}

test("a failed poll keeps the last values received", () => {
	const ready: LiveState = { phase: "ready", state: liveOf(true), receivedAt: 5 };
	const failed = liveAfterError(ready);
	assert.deepEqual(failed, { phase: "error", last: { state: ready.state, receivedAt: 5 } });
	assert.deepEqual(liveAfterError(failed), failed, "a second failure keeps the same values");
	assert.deepEqual(liveAfterError({ phase: "loading" }), { phase: "error", last: null });
	assert.deepEqual(liveAfterError(null), { phase: "error", last: null });
});

test("what the drone page shows for each live phase", () => {
	const online = liveOf(true);
	const offline = liveOf(false);
	assert.deepEqual(liveView({ phase: "loading" }), { kind: "loading" });
	assert.deepEqual(liveView({ phase: "error", last: null }), { kind: "none" });
	assert.deepEqual(liveView({ phase: "ready", state: online, receivedAt: 1 }), { kind: "values", state: online, isStale: false });
	assert.deepEqual(liveView({ phase: "ready", state: offline, receivedAt: 1 }), { kind: "values", state: offline, isStale: true });
	assert.deepEqual(liveView({ phase: "error", last: { state: online, receivedAt: 1 } }), {
		kind: "values",
		state: online,
		isStale: true,
	});
});
