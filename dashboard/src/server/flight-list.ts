import { formatClockUtc, formatDateUtc, formatDecimal, formatDistance, formatDuration, formatPercentUsed } from "../lib/format.ts";
import { type SearchParams, cursorParam, searchParam, utcDayEnd, utcDayStart } from "../lib/list-filters.ts";
import { DRONE_ID } from "./live.ts";
import type { FlightFilter, FlightRow } from "./queries/flights.ts";

export interface FlightListParams {
	filter: FlightFilter;
	/** The readable filter values, as the form shows them and the paging link keeps them. */
	form: { drone: string | null; from: string | null; to: string | null };
	/** A drone or a date is set; the cursor alone is not a filter. */
	isFiltered: boolean;
}

/** `/flights` search params: `drone`, `from` and `to` (UTC dates, `to` included) and the `before` cursor.
 *  A value that cannot be read is ignored. */
export function flightListParams(params: SearchParams): FlightListParams {
	const droneText = searchParam(params.drone);
	const drone = droneText !== null && DRONE_ID.test(droneText) ? droneText : null;
	const fromText = searchParam(params.from);
	const toText = searchParam(params.to);
	const from = utcDayStart(fromText);
	const to = utcDayEnd(toText);
	return {
		filter: { droneId: drone, from, to, before: cursorParam(searchParam(params.before)) },
		form: { drone, from: from === null ? null : fromText, to: to === null ? null : toText },
		isFiltered: drone !== null || from !== null || to !== null,
	};
}

const MISSING = "—";

/** A flight's list cells as text. A flight still in progress has no summary yet, so its values show `—`. */
export function flightCells(flight: FlightRow) {
	const isOpen = flight.ended_at === null;
	let end = "Observed";
	if (isOpen) end = "In flight";
	else if (flight.end_observed === 0) end = "Not observed";
	const height = flight.max_height_m;
	return {
		start: `${formatDateUtc(flight.started_at)}, ${formatClockUtc(flight.started_at)} UTC`,
		duration: isOpen ? MISSING : formatDuration(flight.duration_s),
		maxHeight: isOpen || height === null || !Number.isFinite(height) ? MISSING : `${formatDecimal(height, 1)} m`,
		distance: isOpen ? MISSING : formatDistance(flight.distance_m),
		batteryUsed: isOpen ? MISSING : formatPercentUsed(flight.batt_pct_start, flight.batt_pct_end),
		end,
	};
}
