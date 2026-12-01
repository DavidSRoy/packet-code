"use client";

import type { MapVariant } from "@/components/flight/FlightPathMap";
import { useLeafletMap } from "@/components/flight/useLeafletMap";
import type { MapView } from "@/components/flight/useLeafletMap";
import { StateBox } from "@/components/states/StateBox";

interface Props {
	view: MapView;
	variant: MapVariant;
	routeOrderId: string | null;
}

function regionLabel(variant: MapVariant, hasRoute: boolean): string {
	if (variant === "drone") return "Position, home and flown path";
	return hasRoute ? "Flown path and filed route" : "Flown path";
}

/** The Leaflet map with its key. Mounted only when there is something to draw. */
export function PathMap(props: Props) {
	const { containerRef, hasFailed } = useLeafletMap(props.view);
	if (hasFailed) return <StateBox variant="error" text="Could not load the flight path." />;
	const isDrone = props.variant === "drone";
	return (
		<>
			<div ref={containerRef} className="map" role="region" aria-label={regionLabel(props.variant, props.routeOrderId !== null)} />
			<div className="legend">
				{isDrone && props.view.live !== null ? (
					<span className="key">
						<i className="live" />
						Position
					</span>
				) : null}
				{isDrone && props.view.home !== null ? (
					<span className="key">
						<i className="home" />
						Home
					</span>
				) : null}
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
