"use client";

import { useLeafletMap } from "@/components/flight/useLeafletMap";
import type { MapView } from "@/components/flight/useLeafletMap";
import { StateBox } from "@/components/states/StateBox";

interface Props {
	view: MapView;
	routeOrderId: string | null;
}

/** The Leaflet map with its key. Mounted only when there is something to draw. */
export function PathMap(props: Props) {
	const { containerRef, hasFailed } = useLeafletMap(props.view);
	if (hasFailed) return <StateBox variant="error" text="Could not load the flight path." />;
	const label = props.routeOrderId === null ? "Flown path" : "Flown path and filed route";
	return (
		<>
			<div ref={containerRef} className="map" role="region" aria-label={label} />
			<div className="legend">
				{props.view.scene.runs.length > 0 ? (
					<span className="key">
						<i />
						Flown path
					</span>
				) : null}
				{props.view.scene.gaps.length > 0 ? (
					<span className="key">
						<i className="gapline" />
						No position
					</span>
				) : null}
				{props.routeOrderId !== null && props.view.scene.route !== null ? (
					<span className="key">
						<i className="route" />
						Filed route, {props.routeOrderId}
					</span>
				) : null}
			</div>
		</>
	);
}
