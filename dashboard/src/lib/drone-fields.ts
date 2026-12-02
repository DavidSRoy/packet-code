// The drone page's live fields: labels and value formats from the approved "Drone page fields" table.
// A value of null text (or no lines) is a field the drone did not report; the page shows `Not reported`.

import { flytoStateLabel, tripStateLabel } from "./labels.ts";
import type { DroneState } from "./live-state.ts";

export type FieldValue =
	| { kind: "text"; text: string | null }
	| { kind: "battery"; percent: number | null }
	| { kind: "gps"; quality: string | null }
	| { kind: "lines"; lines: readonly string[] };

export interface LiveField {
	label: string;
	/** Shown only when it has a value, never as `Not reported`. */
	isOptional?: boolean;
	/** The value, or null when an optional field has none. */
	read(state: DroneState): FieldValue | null;
}

export interface LivePanel {
	label: string;
	/** A line under the fields, or null. */
	note: string | null;
	fields: readonly LiveField[];
}

/** One decimal, never `-0.0`. */
function fixed1(value: number): string {
	const out = value.toFixed(1);
	return out === "-0.0" ? "0.0" : out;
}

function whole(value: number): string {
	const out = Math.round(value);
	return `${Object.is(out, -0) ? 0 : out}`;
}

/** 0 to 359, so north reads 0°, not 360°. */
function heading(value: number): string {
	return `${((Math.round(value) % 360) + 360) % 360}`;
}

function text(value: string | null): FieldValue {
	return { kind: "text", text: value };
}

function withUnit(value: number | null, format: (n: number) => string, unit: string): FieldValue {
	return text(value === null ? null : `${format(value)}${unit}`);
}

function either(value: boolean | null, yes: string, no: string): FieldValue {
	return text(value === null ? null : value ? yes : no);
}

/** The pilot radio's signal: 255 means the receiver has no reading. */
const NO_RSSI = 255;

/** The parts of one side's radio reading that the drone reported. */
function radioLines(margin: number | null, noise: number | null): FieldValue {
	const lines: string[] = [];
	if (margin !== null) lines.push(`Margin ${fixed1(margin)} dB`);
	if (noise !== null) lines.push(`Noise floor ${whole(noise)} dBm`);
	return { kind: "lines", lines };
}

export const POSITION_FIELDS: readonly LiveField[] = [
	{ label: "Height", read: (s) => withUnit(s.position?.height_m ?? null, fixed1, " m") },
	{ label: "Heading", read: (s) => withUnit(s.heading_deg, heading, "°") },
];

export const BATTERY_PANEL: LivePanel = {
	label: "Battery",
	note: null,
	fields: [
		{ label: "Charge", read: (s) => ({ kind: "battery", percent: s.battery?.percent ?? null }) },
		{ label: "Voltage", read: (s) => withUnit(s.battery?.voltage_v ?? null, fixed1, " V") },
		{ label: "Current", read: (s) => withUnit(s.battery?.current_a ?? null, fixed1, " A") },
		{ label: "Time left", read: (s) => withUnit(s.battery?.time_left_min ?? null, whole, " min") },
	],
};

export const GPS_PANEL: LivePanel = {
	label: "GPS",
	note: null,
	fields: [
		{ label: "Quality", read: (s) => ({ kind: "gps", quality: s.gps?.quality ?? null }) },
		{ label: "Satellites", read: (s) => withUnit(s.gps?.satellites ?? null, whole, "") },
		{ label: "Accuracy", read: (s) => withUnit(s.gps?.accuracy_m ?? null, fixed1, " m") },
	],
};

export const PILOT_RADIO_PANEL: LivePanel = {
	label: "Pilot radio",
	note: null,
	fields: [
		{ label: "Link", read: (s) => either(s.pilot_radio?.link_ok ?? null, "Connected", "Lost") },
		{
			label: "Signal",
			read: (s) => {
				const rssi = s.pilot_radio?.rssi ?? null;
				return text(rssi === null || rssi === NO_RSSI ? null : `${whole(rssi)} of 254`);
			},
		},
		{ label: "Kill switch", read: (s) => either(s.pilot_radio?.kill_switch_on ?? null, "On", "Off") },
		{ label: "Backend control", read: (s) => either(s.pilot_radio?.backend_switch_on ?? null, "Allowed", "Not allowed") },
	],
};

export const TELEMETRY_RADIO_PANEL: LivePanel = {
	label: "Telemetry radio",
	note: "Ground is the laptop's radio. Air is the drone's radio. A higher margin is better.",
	fields: [
		{ label: "Ground", read: (s) => radioLines(s.telemetry_radio?.gnd_db ?? null, s.telemetry_radio?.gnd_noise ?? null) },
		{ label: "Air", read: (s) => radioLines(s.telemetry_radio?.air_db ?? null, s.telemetry_radio?.air_noise ?? null) },
	],
};

export const TRIP_PANEL: LivePanel = {
	label: "Trip",
	note: null,
	fields: [
		{ label: "Mode", read: (s) => text(s.mode) },
		{ label: "Armed", read: (s) => either(s.armed, "Yes", "No") },
		{
			label: "State",
			read: (s) => {
				const state = s.autonomy?.trip?.state ?? null;
				return text(state === null ? null : tripStateLabel(state));
			},
		},
		{ label: "From", read: (s) => text(s.autonomy?.trip?.from ?? null) },
		{ label: "To", read: (s) => text(s.autonomy?.trip?.to ?? null) },
		{ label: "Progress", read: (s) => withUnit(s.autonomy?.trip?.progress ?? null, whole, "%") },
		{
			label: "Reason",
			isOptional: true,
			read: (s) => {
				const reason = s.autonomy?.trip?.reason ?? null;
				return reason === null || reason === "" ? null : text(reason);
			},
		},
		{
			label: "Fly to point",
			read: (s) => {
				const state = s.flyto?.state ?? null;
				return text(state === null ? null : flytoStateLabel(state));
			},
		},
	],
};

/** Every live panel, in reading order. */
export const LIVE_PANELS: readonly LivePanel[] = [BATTERY_PANEL, GPS_PANEL, PILOT_RADIO_PANEL, TELEMETRY_RADIO_PANEL, TRIP_PANEL];

export interface LiveMessage {
	ts: number;
	severity: number;
	text: string;
}

/** The live state's recent messages with their time in ms, newest first (the telemetry state sends them oldest
 *  first). A message whose time does not parse is left out. */
export function liveMessages(messages: DroneState["messages"]): LiveMessage[] | null {
	if (messages === null) return null;
	const out: LiveMessage[] = [];
	for (const m of messages) {
		const ts = Date.parse(m.time);
		if (Number.isFinite(ts)) out.push({ ts, severity: m.severity, text: m.text });
	}
	return out.sort((a, b) => b.ts - a.ts);
}
