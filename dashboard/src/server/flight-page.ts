import { type Gap, findGaps } from "../lib/gaps.ts";
import type { PathPoint } from "../lib/map-scene.ts";
import type { FlightSample } from "./queries/flights.ts";

/** A flight id as the telemetry Worker makes it (`flt_` and base-36 time plus random hex), checked before any query. */
export const FLIGHT_ID = /^flt_[a-z0-9_-]{1,40}$/;

/** The fields the charts draw. Everything given to a client component is serialized into the page. */
export type ChartSample = Pick<
	FlightSample,
	| "ts"
	| "height_m"
	| "vn_ms"
	| "ve_ms"
	| "batt_pct"
	| "gps_hacc_m"
	| "radio_gnd_db"
	| "radio_gnd_noise_dbm"
	| "radio_air_db"
	| "radio_air_noise_dbm"
>;

export type TimelineSample = Pick<FlightSample, "ts" | "mode" | "trip_state">;

export interface FlightTrack {
	path: PathPoint[];
	timeline: TimelineSample[];
	charts: ChartSample[];
	gaps: Gap[];
}

/** One read of a flight's samples, split into what each panel draws, with the radio and internet gaps. */
export function flightTrack(rows: readonly FlightSample[]): FlightTrack {
	return {
		path: rows.map((r) => ({ ts: r.ts, lat: r.lat, lon: r.lon })),
		timeline: rows.map((r) => ({ ts: r.ts, mode: r.mode, trip_state: r.trip_state })),
		charts: rows.map((r) => ({
			ts: r.ts,
			height_m: r.height_m,
			vn_ms: r.vn_ms,
			ve_ms: r.ve_ms,
			batt_pct: r.batt_pct,
			gps_hacc_m: r.gps_hacc_m,
			radio_gnd_db: r.radio_gnd_db,
			radio_gnd_noise_dbm: r.radio_gnd_noise_dbm,
			radio_air_db: r.radio_air_db,
			radio_air_noise_dbm: r.radio_air_noise_dbm,
		})),
		gaps: findGaps(rows.map((r) => ({ ts: r.ts, link: r.link }))),
	};
}
