"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { LiveFields } from "@/components/drone/LiveFields";
import { FlightPathMap } from "@/components/flight/FlightPathMap";
import type { FlightPathData } from "@/components/flight/FlightPathMap";
import type { LiveState } from "@/components/live/useLiveState";
import { Panel } from "@/components/shell/Panel";
import { POSITION_FIELDS } from "@/lib/drone-fields";
import type { Loadable } from "@/lib/loadable";
import type { DroneTrack } from "@/server/drone-track";

interface Props {
	/** The open or last flight and its path, from history. */
	track: Loadable<DroneTrack>;
	live: LiveState;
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
 *  then its height and heading. The path is history; the rest is live and loads and fails on its own. */
export function PositionPanel(props: Props) {
	const aside = flightLink(props.track);
	const fields = (
		<div className="mt-4">
			<LiveFields live={props.live} fields={POSITION_FIELDS} />
		</div>
	);
	const hasPath = props.track.status === "ready" && props.track.data.map.path.some((p) => p.lat !== null && p.lon !== null);
	// With no path to draw, the map waits on the live position: its loading and error states are the live ones.
	if (props.track.status === "ready" && !hasPath && props.live.phase !== "ready") {
		return (
			<Panel label="Position" aside={aside}>
				<LiveFields live={props.live} fields={POSITION_FIELDS} />
			</Panel>
		);
	}

	const state = props.live.phase === "ready" ? props.live.state : null;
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
