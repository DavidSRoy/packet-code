import { test } from "node:test";
import assert from "node:assert/strict";
import { LIVE_PANELS, POSITION_FIELDS, liveMessages } from "../src/lib/drone-fields.ts";
import type { FieldValue, LiveField } from "../src/lib/drone-fields.ts";
import { flytoStateLabel } from "../src/lib/labels.ts";
import { parseDroneState } from "../src/lib/live-state.ts";
import type { DroneState } from "../src/lib/live-state.ts";

function state(body: object): DroneState {
	const parsed = parseDroneState(JSON.stringify({ drone_id: "mock-v0", online: true, ...body }));
	if (parsed === null) throw new Error("[drone-fields.test:state] The test body did not parse — {}");
	return parsed;
}

const FULL = state({
	position: { lat: 1, lon: 2, height_m: 9.96 },
	heading_deg: 359.6,
	mode: "GUIDED",
	armed: true,
	battery: { percent: 91, voltage_v: 23.14, current_a: 12.06, time_left_min: 7.6 },
	gps: { fix_type: 3, satellites: 18, quality: "good", accuracy_m: 0.84 },
	pilot_radio: { link_ok: true, rssi: 201, kill_switch_on: false, backend_switch_on: true },
	telemetry_radio: { gnd_db: 21.25, gnd_noise: -97.4, air_db: 18, air_noise: null },
	autonomy: { trip: { state: "enroute", from: "qfc", to: "uplace", progress: 49.6, reason: null } },
	flyto: { state: "taking_off" },
	messages: [{ time: "1970-01-01T00:05:00.000Z", severity: 4, text: "Low battery" }],
});

const EMPTY = state({});

function panel(label: string) {
	const found = LIVE_PANELS.find((p) => p.label === label);
	if (found === undefined) throw new Error(`[drone-fields.test:panel] No panel — ${JSON.stringify({ label })}`);
	return found;
}

function read(fields: readonly LiveField[], s: DroneState): [string, FieldValue | null][] {
	return fields.map((f) => [f.label, f.read(s)]);
}

const text = (t: string | null): FieldValue => ({ kind: "text", text: t });

test("the drone page has the approved panels in order", () => {
	assert.deepEqual(
		LIVE_PANELS.map((p) => p.label),
		["Battery", "GPS", "Pilot radio", "Telemetry radio", "Trip"],
	);
	assert.equal(panel("Telemetry radio").note, "Ground is the laptop's radio. Air is the drone's radio. A higher margin is better.");
});

test("position, battery and GPS use the approved formats", () => {
	assert.deepEqual(read(POSITION_FIELDS, FULL), [
		["Height", text("10.0 m")],
		["Heading", text("0°")],
	]);
	assert.deepEqual(read(panel("Battery").fields, FULL), [
		["Charge", { kind: "battery", percent: 91 }],
		["Voltage", text("23.1 V")],
		["Current", text("12.1 A")],
		["Time left", text("8 min")],
	]);
	assert.deepEqual(read(panel("GPS").fields, FULL), [
		["Quality", { kind: "gps", quality: "good" }],
		["Satellites", text("18")],
		["Accuracy", text("0.8 m")],
	]);
});

test("pilot radio words, and a signal of 255 is not a reading", () => {
	assert.deepEqual(read(panel("Pilot radio").fields, FULL), [
		["Link", text("Connected")],
		["Signal", text("201 of 254")],
		["Kill switch", text("Off")],
		["Backend control", text("Allowed")],
	]);
	const other = state({ pilot_radio: { link_ok: false, rssi: 255, kill_switch_on: true, backend_switch_on: false } });
	assert.deepEqual(read(panel("Pilot radio").fields, other), [
		["Link", text("Lost")],
		["Signal", text(null)],
		["Kill switch", text("On")],
		["Backend control", text("Not allowed")],
	]);
});

test("telemetry radio shows the parts the drone reported", () => {
	assert.deepEqual(read(panel("Telemetry radio").fields, FULL), [
		["Ground", { kind: "lines", lines: ["Margin 21.3 dB", "Noise floor -97 dBm"] }],
		["Air", { kind: "lines", lines: ["Margin 18.0 dB"] }],
	]);
});

test("trip fields, with the reason only when there is one", () => {
	assert.deepEqual(read(panel("Trip").fields, FULL), [
		["Mode", text("GUIDED")],
		["Armed", text("Yes")],
		["State", text("En route")],
		["From", text("qfc")],
		["To", text("uplace")],
		["Progress", text("50%")],
		["Reason", null],
		["Fly to point", text("Taking off")],
	]);
	const failed = state({ autonomy: { trip: { state: "failed", reason: "battery under 60%" } } });
	assert.deepEqual(panel("Trip").fields.find((f) => f.label === "Reason")?.read(failed), text("battery under 60%"));
});

test("every field the drone did not report reads as not reported", () => {
	const all = [...POSITION_FIELDS, ...LIVE_PANELS.flatMap((p) => p.fields)];
	for (const [label, value] of read(all, EMPTY)) {
		if (label === "Reason") {
			assert.equal(value, null);
			continue;
		}
		const isMissing =
			value !== null &&
			((value.kind === "text" && value.text === null) ||
				(value.kind === "battery" && value.percent === null) ||
				(value.kind === "gps" && value.quality === null) ||
				(value.kind === "lines" && value.lines.length === 0));
		assert.ok(isMissing, `${label} should be not reported`);
	}
});

test("fly-to states read as the approved words, others as sent", () => {
	assert.deepEqual(
		["idle", "starting", "taking_off", "enroute", "landing", "arrived", "failed", "stopped", "warp"].map(flytoStateLabel),
		["Idle", "Starting", "Taking off", "En route", "Landing", "Arrived", "Failed", "Stopped", "warp"],
	);
});

test("live messages get a time in ms, newest first; a message with no readable time is left out", () => {
	assert.deepEqual(liveMessages(FULL.messages), [{ ts: 300000, severity: 4, text: "Low battery" }]);
	const sent = [
		{ time: "1970-01-01T00:00:01.000Z", severity: 6, text: "first" },
		{ time: "1970-01-01T00:00:02.000Z", severity: 6, text: "second" },
		{ time: "1970-01-01T00:00:03.000Z", severity: 6, text: "third" },
	];
	assert.deepEqual(
		liveMessages(sent)?.map((m) => m.text),
		["third", "second", "first"],
	);
	assert.deepEqual(liveMessages([{ time: "soon", severity: 6, text: "x" }]), []);
	assert.equal(liveMessages(null), null);
});
