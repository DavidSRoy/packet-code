// The live /state fields the pages use. No server imports: the browser hook parses with this too.
// Every field but drone_id and online may be missing in a real response, so each is nullable.

export interface DroneState {
	drone_id: string;
	online: boolean;
	age_s: number | null;
	updated_at: string | null;
	position: { lat: number | null; lon: number | null; height_m: number | null } | null;
	heading_deg: number | null;
	home: { lat: number | null; lon: number | null } | null;
	mode: string | null;
	armed: boolean | null;
	battery: {
		percent: number | null;
		voltage_v: number | null;
		current_a: number | null;
		time_left_min: number | null;
	} | null;
	gps: {
		fix_type: number | null;
		satellites: number | null;
		quality: string | null;
		accuracy_m: number | null;
	} | null;
	pilot_radio: {
		link_ok: boolean | null;
		rssi: number | null;
		kill_switch_on: boolean | null;
		backend_switch_on: boolean | null;
	} | null;
	telemetry_radio: {
		gnd_db: number | null;
		gnd_noise: number | null;
		air_db: number | null;
		air_noise: number | null;
	} | null;
	autonomy: {
		trip: {
			state: string | null;
			from: string | null;
			to: string | null;
			progress: number | null;
			reason: string | null;
		} | null;
	} | null;
	flyto: { state: string | null } | null;
	messages: { time: string; severity: number; text: string }[] | null;
}

/** One answer from /api/live and when the browser got it. */
export interface LiveValues {
	state: DroneState;
	receivedAt: number;
}

/** The live state of one drone as the page polls it. A failed poll keeps the last values received, if any. */
export type LiveState =
	| { phase: "loading" }
	| { phase: "error"; last: LiveValues | null }
	| ({ phase: "ready" } & LiveValues);

/** The state after a failed poll: an error that still carries the last values received. */
export function liveAfterError(previous: LiveState | null): LiveState {
	if (previous === null || previous.phase === "loading") return { phase: "error", last: null };
	if (previous.phase === "error") return previous;
	return { phase: "error", last: { state: previous.state, receivedAt: previous.receivedAt } };
}

/** What a live panel shows: skeletons while the first answer loads, nothing when the service failed before any
 *  answer, else values, greyed (`isStale`) when the drone is offline or the latest poll failed. */
export type LiveView = { kind: "loading" } | { kind: "none" } | { kind: "values"; state: DroneState; isStale: boolean };

export function liveView(live: LiveState): LiveView {
	if (live.phase === "loading") return { kind: "loading" };
	if (live.phase === "error") return live.last === null ? { kind: "none" } : { kind: "values", state: live.last.state, isStale: true };
	return { kind: "values", state: live.state, isStale: !live.state.online };
}

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}
function num(v: unknown): number | null {
	return typeof v === "number" && Number.isFinite(v) ? v : null;
}
function str(v: unknown): string | null {
	return typeof v === "string" ? v : null;
}
function bool(v: unknown): boolean | null {
	return typeof v === "boolean" ? v : null;
}
/** A nested block read field by field, or null when it is not an object. */
function block<T>(v: unknown, read: (o: Obj) => T): T | null {
	return isObj(v) ? read(v) : null;
}

function readMessages(v: unknown): DroneState["messages"] {
	if (!Array.isArray(v)) return null;
	const out: { time: string; severity: number; text: string }[] = [];
	for (const m of v) {
		if (!isObj(m)) continue;
		const time = str(m.time);
		const severity = num(m.severity);
		const text = str(m.text);
		if (time !== null && severity !== null && text !== null) out.push({ time, severity, text });
	}
	return out;
}

/** The state in a /state body; null for text that is not JSON or not an object with a string drone_id and a boolean online. */
export function parseDroneState(body: string): DroneState | null {
	let raw: unknown;
	try {
		raw = JSON.parse(body);
	} catch {
		return null;
	}
	if (!isObj(raw) || typeof raw.drone_id !== "string" || typeof raw.online !== "boolean") return null;
	return {
		drone_id: raw.drone_id,
		online: raw.online,
		age_s: num(raw.age_s),
		updated_at: str(raw.updated_at),
		position: block(raw.position, (o) => ({ lat: num(o.lat), lon: num(o.lon), height_m: num(o.height_m) })),
		heading_deg: num(raw.heading_deg),
		home: block(raw.home, (o) => ({ lat: num(o.lat), lon: num(o.lon) })),
		mode: str(raw.mode),
		armed: bool(raw.armed),
		battery: block(raw.battery, (o) => ({
			percent: num(o.percent),
			voltage_v: num(o.voltage_v),
			current_a: num(o.current_a),
			time_left_min: num(o.time_left_min),
		})),
		gps: block(raw.gps, (o) => ({
			fix_type: num(o.fix_type),
			satellites: num(o.satellites),
			quality: str(o.quality),
			accuracy_m: num(o.accuracy_m),
		})),
		pilot_radio: block(raw.pilot_radio, (o) => ({
			link_ok: bool(o.link_ok),
			rssi: num(o.rssi),
			kill_switch_on: bool(o.kill_switch_on),
			backend_switch_on: bool(o.backend_switch_on),
		})),
		telemetry_radio: block(raw.telemetry_radio, (o) => ({
			gnd_db: num(o.gnd_db),
			gnd_noise: num(o.gnd_noise),
			air_db: num(o.air_db),
			air_noise: num(o.air_noise),
		})),
		autonomy: block(raw.autonomy, (a) => ({
			trip: block(a.trip, (t) => ({
				state: str(t.state),
				from: str(t.from),
				to: str(t.to),
				progress: num(t.progress),
				reason: str(t.reason),
			})),
		})),
		flyto: block(raw.flyto, (o) => ({ state: str(o.state) })),
		messages: readMessages(raw.messages),
	};
}
