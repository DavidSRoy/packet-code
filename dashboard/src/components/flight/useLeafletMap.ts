"use client";

import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type * as Leaflet from "leaflet";
import type { LatLon, MapScene } from "@/lib/map-scene";

export interface MapView {
	scene: MapScene;
	/** Start, last position and gap labels are drawn (the flight page); the drone page draws the path alone. */
	hasLabels: boolean;
	/** The drone's live position and heading in degrees from north, when shown. */
	live: { at: LatLon; headingDeg: number | null } | null;
	home: LatLon | null;
}

const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = "© OpenStreetMap contributors";
const SINGLE_POINT_ZOOM = 18;
const HEADING_PX = 28;

interface Handle {
	L: typeof Leaflet;
	map: Leaflet.Map;
}

function label(text: string): HTMLElement {
	const span = document.createElement("span");
	span.textContent = text;
	return span;
}

function northArrow(): HTMLElement {
	const box = document.createElement("div");
	box.className = "map-north";
	box.textContent = "N";
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	svg.setAttribute("width", "14");
	svg.setAttribute("height", "26");
	svg.setAttribute("viewBox", "0 0 14 26");
	svg.setAttribute("aria-hidden", "true");
	const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
	path.setAttribute("d", "M7 25V1M1 7l6-6 6 6");
	path.setAttribute("fill", "none");
	path.setAttribute("stroke", "currentColor");
	path.setAttribute("stroke-width", "1.5");
	svg.appendChild(path);
	box.appendChild(svg);
	return box;
}

/** The points the view is fitted to: the flown path, the route, the live position and home. */
function fitPoints(view: MapView): LatLon[] {
	const extra = [view.live?.at, view.home ?? undefined].flatMap((p) => (p === undefined ? [] : [p]));
	return [...view.scene.runs.flat(), ...(view.scene.route ?? []), ...extra];
}

/** What the last fit covered: the scene object, and whether a live position and home were known then. */
interface Fitted {
	scene: MapScene;
	hasLive: boolean;
	hasHome: boolean;
}

/** Fit once per data set: when the scene changes, or when a live position or home becomes known for the first
 *  time. A live position that moves never re-fits, so the user's pan and zoom stay. */
function needsFit(fitted: Fitted | null, view: MapView): boolean {
	if (fitted === null || fitted.scene !== view.scene) return true;
	return (view.live !== null && !fitted.hasLive) || (view.home !== null && !fitted.hasHome);
}

function draw(handle: Handle, layer: Leaflet.LayerGroup, view: MapView): void {
	const { L, map } = handle;
	layer.clearLayers();
	const scene = view.scene;
	if (scene.route !== null) {
		L.polyline(scene.route, { className: "map-route", weight: 14, lineCap: "round", interactive: false }).addTo(layer);
	}
	for (const run of scene.runs) {
		if (run.length > 1) L.polyline(run, { className: "map-path", weight: 2.5, lineCap: "round", interactive: false }).addTo(layer);
	}
	for (const gap of scene.gaps) {
		L.polyline([gap.from, gap.to], { className: "map-gapline", weight: 2.5, dashArray: "1 7", lineCap: "round", interactive: false }).addTo(layer);
		if (!view.hasLabels) continue;
		const middle: LatLon = [(gap.from[0] + gap.to[0]) / 2, (gap.from[1] + gap.to[1]) / 2];
		L.tooltip({ permanent: true, direction: "right", offset: [10, 0], className: "map-label is-quiet" })
			.setLatLng(middle)
			.setContent(label(gap.label))
			.addTo(layer);
	}
	if (view.home !== null) L.circleMarker(view.home, { className: "map-home", radius: 5, weight: 2, interactive: false }).addTo(layer);
	if (view.hasLabels && scene.start !== null) {
		L.circleMarker(scene.start.at, { className: "map-start", radius: 7, weight: 2.5 })
			.bindTooltip(label(scene.start.label), { permanent: true, direction: "right", offset: [10, 0], className: "map-label" })
			.addTo(layer);
	}
	if (view.hasLabels && scene.last !== null) {
		L.circleMarker(scene.last.at, { className: "map-last", radius: 7, weight: 2 })
			.bindTooltip(label(scene.last.label), { permanent: true, direction: "right", offset: [10, 0], className: "map-label" })
			.addTo(layer);
	}
	if (view.live !== null) {
		if (view.live.headingDeg !== null) {
			const from = map.latLngToLayerPoint(view.live.at);
			const angle = (view.live.headingDeg * Math.PI) / 180;
			const to = map.layerPointToLatLng(L.point(from.x + Math.sin(angle) * HEADING_PX, from.y - Math.cos(angle) * HEADING_PX));
			L.polyline([view.live.at, to], { className: "map-heading", weight: 3, lineCap: "round", interactive: false }).addTo(layer);
		}
		L.circleMarker(view.live.at, { className: "map-live", radius: 8, weight: 2, interactive: false }).addTo(layer);
	}
}

/** A Leaflet map on OpenStreetMap tiles in the returned container. Leaflet is loaded in the browser only.
 *  The view fits once per data set (see `needsFit`), never because the live position moved.
 *  `view.scene` must keep its identity across live updates: the owner memoizes it on the flight data only. */
export function useLeafletMap(view: MapView): { containerRef: RefObject<HTMLDivElement | null>; hasFailed: boolean } {
	const containerRef = useRef<HTMLDivElement>(null);
	const [handle, setHandle] = useState<Handle | null>(null);
	const [hasFailed, setHasFailed] = useState(false);
	const fitted = useRef<Fitted | null>(null);

	useEffect(() => {
		const container = containerRef.current;
		if (container === null) return;
		let isStopped = false;
		let map: Leaflet.Map | undefined;
		import("leaflet")
			.then((L) => {
				if (isStopped) return;
				map = L.map(container, { scrollWheelZoom: false });
				// The approved attribution is the tile credit alone, without Leaflet's own prefix link.
				map.attributionControl.setPrefix(false);
				L.tileLayer(TILE_URL, { attribution: ATTRIBUTION, maxZoom: 19 }).addTo(map);
				L.control.scale({ imperial: false, position: "bottomleft" }).addTo(map);
				const north = new L.Control({ position: "bottomright" });
				north.onAdd = northArrow;
				north.addTo(map);
				fitted.current = null;
				setHandle({ L, map });
			})
			.catch((error: unknown) => {
				if (isStopped) return;
				const reason = error instanceof Error ? error.message : "unknown";
				console.error(`[FlightPathMap:useLeafletMap] Leaflet did not load — ${JSON.stringify({ reason })}`);
				setHasFailed(true);
			});
		return () => {
			isStopped = true;
			map?.remove();
			setHandle(null);
		};
	}, []);

	useEffect(() => {
		if (handle === null) return;
		const points = fitPoints(view);
		if (points.length > 0 && needsFit(fitted.current, view)) {
			fitted.current = { scene: view.scene, hasLive: view.live !== null, hasHome: view.home !== null };
			if (points.length === 1) handle.map.setView(points[0], SINGLE_POINT_ZOOM);
			else handle.map.fitBounds(handle.L.latLngBounds(points), { padding: [40, 40], maxZoom: 19 });
		}
		const layer = handle.L.layerGroup().addTo(handle.map);
		const redraw = () => draw(handle, layer, view);
		redraw();
		handle.map.on("zoomend", redraw);
		return () => {
			handle.map.off("zoomend", redraw);
			layer.remove();
		};
	}, [handle, view]);

	return { containerRef, hasFailed };
}
