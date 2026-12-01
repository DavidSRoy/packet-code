"use client";

import { use } from "react";
import { PositionPanel } from "@/components/drone/PositionPanel";
import type { LiveView } from "@/lib/live-state";
import type { Loadable } from "@/lib/loadable";
import type { DroneTrack } from "@/server/drone-track";

interface Props {
	/** Started by the page on the server; it never rejects (a failed query resolves to an error value). */
	track: Promise<Loadable<DroneTrack>>;
	view: LiveView;
}

/** The position panel once the track has arrived. Suspends until then; the owner's fallback shows it loading.
 *  The resolved track keeps its identity across live updates, so the map fits once. */
export function TrackedPosition(props: Props) {
	const track = use(props.track);
	return <PositionPanel track={track} view={props.view} />;
}
