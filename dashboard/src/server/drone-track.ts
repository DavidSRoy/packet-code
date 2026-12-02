import type { FlightPathData } from "@/components/flight/FlightPathMap";
import type { HistoryDb } from "./history-db.ts";
import { flightSamples, latestFlightOf } from "./queries/flights.ts";

export interface DroneTrack {
	/** The open flight, or the last one when none is open; null for a drone that has never flown. */
	flight: { id: string; startedAt: number; isOpen: boolean } | null;
	/** That flight's positions for the map. The drone page draws no filed route. */
	map: FlightPathData;
}

/** The flight the drone page draws: the open flight, else the last one, with its positions. */
export async function droneTrack(db: HistoryDb, droneId: string): Promise<DroneTrack> {
	const flight = await latestFlightOf(db, droneId);
	if (flight === null) return { flight: null, map: { path: [], route: null } };
	const { rows } = await flightSamples(db, flight.id);
	return {
		flight: { id: flight.id, startedAt: flight.started_at, isOpen: flight.ended_at === null },
		map: { path: rows.map((r) => ({ ts: r.ts, lat: r.lat, lon: r.lon })), route: null },
	};
}
