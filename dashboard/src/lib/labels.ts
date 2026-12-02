// The words a user reads for values the drone and the server send as codes.
// Codes without an approved word are shown as sent.

/** The approved word for a sent code, or the code itself. Only the map's own keys count: a code such as
 *  `constructor` or `toString` must never resolve to an inherited object member. */
export function wordFor(words: Readonly<Record<string, string>>, code: string): string {
	return Object.hasOwn(words, code) ? words[code] : code;
}

const TRIP_STATES: Readonly<Record<string, string>> = {
	idle: "Idle",
	starting: "Starting",
	uploading: "Uploading route",
	enroute: "En route",
	landing: "Landing",
	arrived: "Arrived",
	holding: "Holding",
	returning: "Returning",
	failed: "Failed",
	pilot: "Pilot in control",
};

export function tripStateLabel(state: string): string {
	return wordFor(TRIP_STATES, state);
}

const ORDER_STATUSES: Readonly<Record<string, string>> = {
	placed: "Placed",
	accepted: "Accepted",
	picked_up: "Picked up",
	loaded: "Loaded",
	in_flight: "In flight",
	delivered: "Delivered",
	failed: "Failed",
	cancelled: "Cancelled",
};

/** The order status codes, in the approved order, for a status choice. */
export const ORDER_STATUS_CODES: readonly string[] = Object.keys(ORDER_STATUSES);

export function orderStatusLabel(status: string): string {
	return wordFor(ORDER_STATUSES, status);
}

const SEVERITIES = ["Emergency", "Alert", "Critical", "Error", "Warning", "Notice", "Info", "Debug"] as const;

/** MAVLink severity: 0 is the most severe, 7 the least. Out-of-range values read as the nearest end. */
export function severityName(severity: number): string {
	const index = Math.min(SEVERITIES.length - 1, Math.max(0, Math.round(severity)));
	return SEVERITIES[index];
}

/** How a severity is drawn: 0 to 3 critical, 4 warning, 5 to 7 info. */
export function severityTone(severity: number): "critical" | "warning" | "info" {
	if (severity <= 3) return "critical";
	if (severity === 4) return "warning";
	return "info";
}

export type GpsQuality = "good" | "poor" | "bad";

export function gpsQuality(value: string | null): GpsQuality | null {
	return value === "good" || value === "poor" || value === "bad" ? value : null;
}

const GPS_LABELS: Readonly<Record<GpsQuality, string>> = { good: "Good", poor: "Poor", bad: "Bad" };

export function gpsQualityLabel(value: string | null): string | null {
	const quality = gpsQuality(value);
	return quality === null ? null : GPS_LABELS[quality];
}

const FLYTO_STATES: Readonly<Record<string, string>> = {
	idle: "Idle",
	starting: "Starting",
	taking_off: "Taking off",
	enroute: "En route",
	landing: "Landing",
	arrived: "Arrived",
	failed: "Failed",
	stopped: "Stopped",
};

export function flytoStateLabel(state: string): string {
	return wordFor(FLYTO_STATES, state);
}

export type FlightPhase = "in_flight" | "finished" | "end_not_observed";

export function flightPhase(flight: { ended_at: number | null; end_observed: number | null }): FlightPhase {
	if (flight.ended_at === null) return "in_flight";
	return flight.end_observed === 0 ? "end_not_observed" : "finished";
}

export const FLIGHT_PHASE_LABELS: Readonly<Record<FlightPhase, string>> = {
	in_flight: "In flight",
	finished: "Finished",
	end_not_observed: "End not observed",
};
