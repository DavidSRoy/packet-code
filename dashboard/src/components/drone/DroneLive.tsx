"use client";

import { Suspense, useMemo } from "react";
import { LiveFields } from "@/components/drone/LiveFields";
import { PositionPanel } from "@/components/drone/PositionPanel";
import { TrackedPosition } from "@/components/drone/TrackedPosition";
import { LiveStatus } from "@/components/fleet/LiveStatus";
import { MessageList } from "@/components/flight/MessageList";
import { useLiveState } from "@/components/live/useLiveState";
import { PageHeader } from "@/components/shell/PageHeader";
import { Panel } from "@/components/shell/Panel";
import { LIVE_PANELS, liveMessages } from "@/lib/drone-fields";
import type { LiveMessage } from "@/lib/drone-fields";
import type { Loadable } from "@/lib/loadable";
import type { DroneTrack } from "@/server/drone-track";

interface Props {
	droneId: string;
	/** The open or last flight and its path, loaded on the server once per page load. */
	track: Promise<Loadable<DroneTrack>>;
}

/** Battery and GPS, the first two live panels. */
const SIDE_PANELS = 2;

/** The drone page's content. It owns the one live poll for the drone and hands the state to every panel. */
export function DroneLive(props: Props) {
	const live = useLiveState(props.droneId);
	const isOffline = live.phase === "ready" && !live.state.online;
	const messages = useMemo((): Loadable<readonly LiveMessage[]> => {
		if (live.phase !== "ready") return { status: live.phase };
		// Messages the drone did not send read as none.
		return { status: "ready", data: liveMessages(live.state.messages) ?? [] };
	}, [live]);

	return (
		<>
			<PageHeader title={props.droneId} aside={<LiveStatus live={live} />} />
			{isOffline ? <p className="cap -mt-4 mb-6">Values from the last update.</p> : null}
			<div className="drone-grid">
				<div className="drone-position">
					<Suspense fallback={<PositionPanel track={{ status: "loading" }} live={live} />}>
						<TrackedPosition track={props.track} live={live} />
					</Suspense>
				</div>
				{/* Battery and GPS stack beside the map on wide screens; the other panels run under it. */}
				<div className="drone-side">
					{LIVE_PANELS.slice(0, SIDE_PANELS).map((panel) => (
						<Panel key={panel.label} label={panel.label}>
							<LiveFields live={live} fields={panel.fields} note={panel.note} />
						</Panel>
					))}
				</div>
				{LIVE_PANELS.slice(SIDE_PANELS).map((panel) => (
					<Panel key={panel.label} label={panel.label}>
						<LiveFields live={live} fields={panel.fields} note={panel.note} />
					</Panel>
				))}
				<div className="drone-messages">
					<MessageList state={messages} variant={{ kind: "recent" }} />
				</div>
			</div>
		</>
	);
}
