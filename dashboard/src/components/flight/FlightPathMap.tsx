"use client";

import "leaflet/dist/leaflet.css";
import { useMemo } from "react";
import { PathMap } from "@/components/flight/PathMap";
import type { MapView } from "@/components/flight/useLeafletMap";
import { Panel } from "@/components/shell/Panel";
import { StateBox } from "@/components/states/StateBox";
import type { Loadable } from "@/lib/loadable";
import { mapScene } from "@/lib/map-scene";
import type { PathPoint } from "@/lib/map-scene";

export interface FlightPathData {
	/** The flight's positions in ts order; a missing position is drawn as a gap. */
	path: readonly PathPoint[];
	/** The filed route of the linked delivery, as [lat, lon] points, with its order id. */
	route: { orderId: string; points: readonly (readonly number[])[] } | null;
}

interface Props {
	state: Loadable<FlightPathData>;
	/** The flight's start, for the time labels. */
	startedAt: number;
	/** An open flight says no positions were recorded yet; a finished one that none were. */
	isInFlight: boolean;
	/** The drone's live position, when the page shows it. */
	live?: { lat: number; lon: number; headingDeg: number | null } | null;
	home?: { lat: number; lon: number } | null;
}

/** The flown path on an OpenStreetMap map: gaps in position dotted, start and last position marked,
 *  the filed route as a wide red wash, with a scale and north. Fits its view to what it is given. */
export function FlightPathMap(props: Props) {
	const data = props.state.status === "ready" ? props.state.data : null;
	const liveLat = props.live?.lat ?? null;
	const liveLon = props.live?.lon ?? null;
	const heading = props.live?.headingDeg ?? null;
	const homeLat = props.home?.lat ?? null;
	const homeLon = props.home?.lon ?? null;
	// The scene depends on the flight data only, so a live update keeps it and the map does not re-fit.
	const scene = useMemo(
		() => (data === null ? null : mapScene(data.path, props.startedAt, data.route?.points ?? null)),
		[data, props.startedAt],
	);
	const view = useMemo((): MapView | null => {
		if (scene === null) return null;
		return {
			scene,
			live: liveLat === null || liveLon === null ? null : { at: [liveLat, liveLon], headingDeg: heading },
			home: homeLat === null || homeLon === null ? null : [homeLat, homeLon],
		};
	}, [scene, liveLat, liveLon, heading, homeLat, homeLon]);

	if (props.state.status === "loading") {
		return (
			<Panel label="Flown path">
				<StateBox variant="loading" text="Loading the path…" />
			</Panel>
		);
	}
	if (view === null) {
		return (
			<Panel label="Flown path">
				<StateBox variant="error" text="Could not load the flight path." />
			</Panel>
		);
	}
	if (view.scene.runs.length === 0 && view.live === null) {
		return (
			<Panel label="Flown path">
				<StateBox
					variant="empty"
					text={props.isInFlight ? "No positions recorded for this flight yet." : "No position was recorded for this flight."}
				/>
			</Panel>
		);
	}
	return (
		<Panel label="Flown path">
			<PathMap view={view} routeOrderId={data?.route?.orderId ?? null} />
		</Panel>
	);
}
