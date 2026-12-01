import { formatSinceStart } from "./format.ts";
import { INTERNET_GAP_MS } from "./gaps.ts";

export type LatLon = [number, number];

export interface PathPoint {
	ts: number;
	lat: number | null;
	lon: number | null;
}

export interface MapScene {
	/** Runs of the flown path with a position at every point. */
	runs: LatLon[][];
	/** Where the position was missing, from the last position before to the first one after. */
	gaps: { from: LatLon; to: LatLon; label: string }[];
	start: { at: LatLon; label: string } | null;
	/** Null when the path has a single position: the start marks it. */
	last: { at: LatLon; label: string } | null;
	/** The filed route, when it has at least two points. */
	route: LatLon[] | null;
}

function isCoordinate(n: number | null | undefined): n is number {
	return typeof n === "number" && Number.isFinite(n);
}

function toRoute(route: readonly (readonly number[])[] | null): LatLon[] | null {
	if (route === null) return null;
	const points: LatLon[] = [];
	for (const point of route) {
		const lat = point[0];
		const lon = point[1];
		if (isCoordinate(lat) && isCoordinate(lon)) points.push([lat, lon]);
	}
	return points.length >= 2 ? points : null;
}

/** What the map draws for a flight: the path in ts order, split where the position is missing or the updates
 *  stopped for longer than an internet gap, labelled with the time since `startedAt`. */
export function mapScene(path: readonly PathPoint[], startedAt: number, route: readonly (readonly number[])[] | null): MapScene {
	const runs: LatLon[][] = [];
	const gaps: MapScene["gaps"] = [];
	let current: LatLon[] = [];
	let previous: { at: LatLon; ts: number } | null = null;
	let first: { at: LatLon; ts: number } | null = null;
	let isBroken = false;
	let lastSeenTs: number | null = null;

	for (const point of path) {
		if (lastSeenTs !== null && point.ts - lastSeenTs > INTERNET_GAP_MS) isBroken = true;
		lastSeenTs = point.ts;
		if (!isCoordinate(point.lat) || !isCoordinate(point.lon)) {
			isBroken = true;
			continue;
		}
		const at: LatLon = [point.lat, point.lon];
		if (first === null) first = { at, ts: point.ts };
		if (isBroken && previous !== null) {
			runs.push(current);
			current = [];
			gaps.push({
				from: previous.at,
				to: at,
				label: `No position, ${formatSinceStart(previous.ts, startedAt)} to ${formatSinceStart(point.ts, startedAt)}`,
			});
		}
		isBroken = false;
		current.push(at);
		previous = { at, ts: point.ts };
	}
	if (current.length > 0) runs.push(current);

	const hasOnePosition = runs.length === 1 && runs[0].length === 1;
	return {
		runs,
		gaps,
		start: first === null ? null : { at: first.at, label: `Start ${formatSinceStart(first.ts, startedAt)}` },
		last:
			previous === null || hasOnePosition
				? null
				: { at: previous.at, label: `Last position ${formatSinceStart(previous.ts, startedAt)}` },
		route: toRoute(route),
	};
}
