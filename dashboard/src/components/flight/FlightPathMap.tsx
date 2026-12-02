"use client";

import "leaflet/dist/leaflet.css";
import { useMemo } from "react";
import type { ReactNode } from "react";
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

/** `flight`: the flight page's `Flown path` panel, with start, last position and gap labels.
 *  `drone`: the drone page's `Position` panel: live position, home and the flown path, unlabelled.
 *  `delivery`: the delivery page's `Route` panel: the filed route and the flown path, unlabelled. */
export type MapVariant = "flight" | "drone" | "delivery";

interface Props {
	state: Loadable<FlightPathData>;
	/** The flight's start, for the time labels. */
	startedAt: number;
	/** An open flight says no positions were recorded yet; a finished one that none were. */
	isInFlight: boolean;
	/** The drone's live position, when the page shows it. */
	live?: { lat: number; lon: number; headingDeg: number | null } | null;
	home?: { lat: number; lon: number } | null;
	variant?: MapVariant;
	/** Delivery page: the filed route to draw when the flown path could not be read. */
	fallbackRoute?: FlightPathData["route"];
	/** Shown at the right of the panel label. */
	aside?: ReactNode;
	/** Shown under the map and its key. */
	children?: ReactNode;
}

/** One shared empty path, so the scene keeps its identity across renders. */
const NO_PATH: FlightPathData = { path: [], route: null };

const PANEL_LABELS: Readonly<Record<MapVariant, string>> = { flight: "Flown path", drone: "Position", delivery: "Route" };

// The delivery page words its panel states by the delivery, as its other panels do.
const LOADING_TEXT: Readonly<Record<MapVariant, string>> = {
	flight: "Loading the path…",
	drone: "Loading the path…",
	delivery: "Loading the delivery…",
};
const ERROR_TEXT: Readonly<Record<MapVariant, string>> = {
	flight: "Could not load the flight path.",
	drone: "Could not load the flight path.",
	delivery: "Could not load the delivery.",
};

function emptyText(variant: MapVariant, isInFlight: boolean): string {
	if (variant === "delivery") return "No route was filed for this delivery.";
	if (variant === "drone") return "No position reported.";
	return isInFlight ? "No positions recorded for this flight yet." : "No position was recorded for this flight.";
}

/** The flown path on an OpenStreetMap map: gaps in position dotted, start and last position marked,
 *  the filed route as a wide red wash, with a scale and north. Fits its view to what it is given. */
export function FlightPathMap(props: Props) {
	const variant = props.variant ?? "flight";
	const isPathFailed = props.state.status === "error";
	const fallbackRoute = props.fallbackRoute ?? null;
	const routeOnly = useMemo((): FlightPathData | null => (fallbackRoute === null ? null : { path: [], route: fallbackRoute }), [fallbackRoute]);
	// A failed path on the drone page still leaves the live position and home on the map, drawn over no path;
	// on the delivery page it leaves the filed route.
	let data: FlightPathData | null = null;
	if (props.state.status === "ready") data = props.state.data;
	else if (variant === "drone" && isPathFailed) data = NO_PATH;
	else if (variant === "delivery" && isPathFailed) data = routeOnly;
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
			hasLabels: variant === "flight",
			live: liveLat === null || liveLon === null ? null : { at: [liveLat, liveLon], headingDeg: heading },
			home: homeLat === null || homeLon === null ? null : [homeLat, homeLon],
		};
	}, [scene, variant, liveLat, liveLon, heading, homeLat, homeLon]);
	const label = PANEL_LABELS[variant];

	if (props.state.status === "loading") {
		return (
			<Panel label={label} aside={props.aside}>
				<StateBox variant="loading" text={LOADING_TEXT[variant]} />
				{props.children}
			</Panel>
		);
	}
	if (view === null || (isPathFailed && view.live === null && view.home === null && view.scene.route === null)) {
		return (
			<Panel label={label} aside={props.aside}>
				<StateBox variant="error" text={ERROR_TEXT[variant]} />
				{props.children}
			</Panel>
		);
	}
	// A filed route alone is a map on the delivery page: the flight may not have started.
	const hasRoute = variant === "delivery" && view.scene.route !== null;
	if (view.scene.runs.length === 0 && view.live === null && !hasRoute) {
		return (
			<Panel label={label} aside={props.aside}>
				<StateBox variant="empty" text={emptyText(variant, props.isInFlight)} />
				{props.children}
			</Panel>
		);
	}
	return (
		<Panel label={label} aside={props.aside}>
			{isPathFailed ? (
				<div className="mb-4">
					{/* The delivery's other panels say `the delivery`; this one is the path alone, with the route drawn. */}
					<StateBox variant="error" text={ERROR_TEXT.flight} />
				</div>
			) : null}
			<PathMap view={view} variant={variant} routeOrderId={data?.route?.orderId ?? null} />
			{props.children}
		</Panel>
	);
}
