"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { LiveFields } from "@/components/drone/LiveFields";
import { FlightPathMap } from "@/components/flight/FlightPathMap";
import type { FlightPathData } from "@/components/flight/FlightPathMap";
import { Panel } from "@/components/shell/Panel";
import { POSITION_FIELDS } from "@/lib/drone-fields";
import type { LiveView } from "@/lib/live-state";
import type { Loadable } from "@/lib/loadable";
import type { DroneTrack } from "@/server/drone-track";

interface Props {
	/** The open or last flight and its path, from history. */
	track: Loadable<DroneTrack>;
	/** The live values: current, or the last ones received while the telemetry service fails. */
	view: LiveView;
}

/** The link to the flight the map draws, once history has loaded. */
function flightLink(track: Loadable<DroneTrack>): ReactNode {
	if (track.status !== "ready") return null;
	const flight = track.data.flight;
	if (flight === null) return <span className="small muted">No flights yet.</span>;
	return (
		<Link className="small font-bold" href={`/flights/${encodeURIComponent(flight.id)}`}>
			{flight.isOpen ? "See the open flight" : "See the last flight"}
		</Link>
	);
}

function point(lat: number | null | undefined, lon: number | null | undefined): { lat: number; lon: number } | null {
	return lat === null || lat === undefined || lon === null || lon === undefined ? null : { lat, lon };
}

/** The drone's live position, heading and home on the map with the path of its open or last flight,
 *  then its height and heading. The path is history; the rest is live. The last values received stay on the map
 *  while the telemetry service fails, so the map stays mounted and keeps the user's pan and zoom. */
export function PositionPanel(props: Props) {
	const aside = flightLink(props.track);
	const fields = (
		<div className="mt-4">
			<LiveFields view={props.view} fields={POSITION_FIELDS} />
		</div>
	);
	const hasPath = props.track.status === "ready" && props.track.data.map.path.some((p) => p.lat !== null && p.lon !== null);
	// With no path to draw, the map waits for the first live answer.
	if (props.track.status === "ready" && !hasPath && props.view.kind === "loading") {
		return (
			<Panel label="Position" aside={aside}>
				<LiveFields view={props.view} fields={POSITION_FIELDS} />
			</Panel>
		);
	}

	const state = props.view.kind === "values" ? props.view.state : null;
	const position = point(state?.position?.lat, state?.position?.lon);
	const mapState: Loadable<FlightPathData> =
		props.track.status === "ready" ? { status: "ready", data: props.track.data.map } : props.track;
	const flight = props.track.status === "ready" ? props.track.data.flight : null;
	return (
		<FlightPathMap
			variant="drone"
			state={mapState}
			startedAt={flight?.startedAt ?? 0}
			isInFlight={flight?.isOpen ?? false}
			live={position === null ? null : { ...position, headingDeg: state?.heading_deg ?? null }}
			home={point(state?.home?.lat, state?.home?.lon)}
			aside={aside}
		>
			{fields}
		</FlightPathMap>
	);
}
